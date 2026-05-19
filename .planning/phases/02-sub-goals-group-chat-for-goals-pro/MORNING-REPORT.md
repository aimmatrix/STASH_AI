# Phase 02 — Morning Report

**Phase:** Sub-goals + Group Chat for Goals (Pro)
**Executed:** overnight 2026-05-16 (Sonnet-driven autonomous gsd execute)
**Result:** ✅ All 16 plans complete · 6 migrations live · 1 new edge function deployed · 308/308 tests pass · 0 typecheck errors · 0 security advisor warnings on new objects

---

## TL;DR (60 seconds)

You can now:
- Open a goal you own/co-own → see an inline `<SubGoalList>` under the parent progress bar
- (Pro only) tap "+ Add sub-goal" → `SubGoalBottomSheet` opens → create a named sub-goal with optional target
- Open the contribution sheet → pick a sub-goal chip to earmark your contribution to it (Pro + non-Pro can both do this for existing sub-goals)
- Open a **shared** goal → tap the chat icon in the header → land on `app/goal-chat/[id].tsx` with real-time messaging
- Receive a push notification when someone messages your shared goal → tap → deep-link straight to the chat
- (Pro) scroll back through full chat history; (non-Pro) see only most-recent 50 messages with an inline upsell card

**Two things need your touch in the morning** (both clearly described below):
1. Set two Postgres GUCs so chat-message push notifications actually fire (~30 seconds)
2. Re-deploy `notify-goal-contribution` via Supabase CLI (MCP refused) so contributions to a sub-goal show "Sarah added £50 to Activities" instead of "Sarah added £50 to the group goal!" (~1 minute)

---

## What was built

### Database (6 migrations applied via Supabase MCP, all live)

| Migration | What it adds |
|---|---|
| `sub_goals_schema` | `goals.parent_goal_id` (self-ref, ON DELETE CASCADE) + partial index + `trg_goals_single_level_sub_goals` trigger enforcing one level of nesting |
| `goal_contribution_earmarks` | `goal_contributions.sub_goal_id` (ON DELETE SET NULL) + partial index + `get_sub_goal_progress(parent_goal_id)` RPC (returns derived current_amount per sub-goal, owner+contributor auth check) |
| `goal_chat_messages` | `goal_chat_messages` table (id, goal_id, sender_id, body 1..2000, created_at) + `(goal_id, created_at DESC)` index + RLS (members SELECT/INSERT, sender DELETE within 5min, UPDATE denied) + realtime publication + `goal_chat_fetch(goal_id, before_ts?)` RPC returning `{messages, capped}` (server caps non-Pro at 50 rows) |
| `chat_notification_dedup` | `goal_chat_notification_dedup` table (per-`(goal,sender)` 30s window) + `trg_notify_goal_chat_message` AFTER INSERT trigger that POSTs to the edge function via `pg_net` |
| `chat_notification_trailing_summary` | `chat_notification_trailing_summary()` function + `pg_cron` job (every minute) that sends "+N more messages" follow-up pushes for bursts that ended in silence |
| `sub_goal_rpcs` | `is_member_of_goal()` helper (REVOKE-FROM-PUBLIC + GRANT-TO-authenticated) + `create_sub_goal(parent, name, target?)` / `update_sub_goal(id, name?, target?)` / `delete_sub_goal(id)` — all SECURITY DEFINER, Pro-gated server-side via `profiles.is_pro` |
| `contribution_sub_goal_followup` | `trg_goal_contributions_sub_goal_followup` BEFORE UPDATE trigger that lets the contributor set `sub_goal_id` only within 60s of `created_at` and only NULL→non-NULL (defence-in-depth on top of RLS) + adds `goal_contributions_own_update` policy if missing |

### Edge functions

| Function | Status | Notes |
|---|---|---|
| `notify-goal-chat-message` | ✅ Deployed (v1, verify_jwt=false) | Auth via `Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY}`. Two branches: per-message (in-function dedup; first message of window → push, subsequent → silent counter bump); trailing-summary (pg_cron call → "+N more" follow-up). |
| `notify-goal-contribution` | ⚠️ NOT redeployed | File on disk has the D-21 sub-goal-name branch ready. **MCP `deploy_edge_function` returned `InternalServerErrorException` on three attempts** — see _morning-notes/notify-goal-contribution-deploy-skip.md for the one-line CLI fix. |

### Client (React Native / Expo)

| File | Change |
|---|---|
| `lib/goals.ts` | Added `'sub_goal_changed'` to the `GoalsChangedReason` union; exported the type |
| `lib/subscription.ts` | Added `canCreateSubGoal()` and `canScrollFullChatHistory()` Pro-gate helpers |
| `hooks/useSubGoals.ts` | NEW — `useSubGoals(parentGoalId)`: fetches via `get_sub_goal_progress`, subscribes to realtime postgres_changes on `goals` (filtered by `parent_goal_id`) AND `goal_contributions` (filtered by `goal_id`), exposes `{subGoals, loading, error, refetch, create, update, remove}`. 4 RPC calls. |
| `hooks/useGoalChat.ts` | NEW — `useGoalChat(goalId)`: paginates via `goal_chat_fetch`, optimistic-prepend send (prepends BEFORE await — verified by test), realtime subscription on `goal_chat_messages` filtered by `goal_id`, exposes `{messages, capped, loading, error, hasMore, loadOlder, send}` with sticky-true capped flag. |
| `hooks/useGoals.ts` | Split into two filtered queries: owned (`.eq('user_id').is('parent_goal_id', null)`) + joined-shared (`.in('id', joined).neq('user_id').is('parent_goal_id', null)`). Sub-goals no longer appear as top-level rows. Adds derived `subGoalCounts` map for badges. |
| `hooks/useGoalWithdrawals.ts` | `WithdrawResult` extended with optional `contribution_id` so personal-save path can do the follow-up earmark UPDATE |
| `components/SubGoalBottomSheet.tsx` | NEW — Modeled on `GoalBottomSheet`. Fields: name (required), target (optional). No date, no shared-toggle. CREATE-only (EDIT deferred — flagged below). |
| `components/SubGoalList.tsx` | NEW — Inline sub-goal list with mini progress bars. Pro-gated "+ Add sub-goal" dashed button that opens an embedded `SubGoalBottomSheet` via ref. |
| `components/SubGoalPicker.tsx` | NEW — Chip row used inside the contribution sheet. Default = unallocated. |
| `app/(tabs)/goals/[id].tsx` | Header chat icon (shared-goal renderer only) routing to `/goal-chat/${id}`. `<SubGoalList>` inline under the parent progress bar in BOTH personal AND shared renderers. `<SubGoalPicker>` above the Confirm/Add Savings button in both contribution flows. Follow-up `.update({sub_goal_id})` issued after RPC succeeds and a sub-goal was picked. |
| `app/(tabs)/goals/index.tsx` | Sub-goal-count badge rendered on parent goal rows ("3 sub-goals"). |
| `app/goal-chat/[id].tsx` | NEW screen — SafeAreaView + KeyboardAvoidingView + inverted FlatList. Own bubbles right (green), other bubbles left (grey) with initials avatar. First-name-only sender display via `deriveDisplayName`. Pro upsell footer gated on `capped` from the RPC (NOT `!hasMore`). Empty state: "Be the first to say something about {goalName}". |
| `app/_layout.tsx` | Registered `<Stack.Screen name="goal-chat/[id]" />`. Added `{type:'goal_chat_message'}` branch to `handleTypedNotificationTap` routing to `/goal-chat/${goal_id}` with `stashai:///goal-chat/${id}` cold-start fallback. |

### Tests added (jest, all passing)

- `__tests__/useSubGoals.test.ts` — 6 tests (null/undefined parent, initial fetch, create+emit, remove+emit, pro_required throw)
- `__tests__/useGoalChat.test.ts` — 7 tests including the optimistic-prepend-before-await ordering test
- `__tests__/goalChatScreen.test.tsx` — 13 tests covering helpers, empty state, bubble alignment, all three upsell visibility cases, send-error rollback

**Full suite:** 29 suites, 308 tests, 0 failures.

---

## What needs your eyes (in priority order)

### 1. ⚠️ Set the two GUCs so chat-message push notifications fire (~30 seconds)

The chat-message trigger calls into the edge function via `pg_net.http_post`. It needs two Postgres GUCs that I could NOT set without the `service_role_key` value (the Supabase MCP doesn't expose it, only publishable/anon keys).

**The trigger currently RAISES WARNING and skips push fanout when these are unset** — so chat itself works, push notifications just don't fire. Once you set them, pushes start working immediately (no redeploy needed).

Run in Supabase SQL Editor:
```sql
ALTER DATABASE postgres
  SET app.settings.supabase_url = 'https://inilmwnucqhxdnznlidt.supabase.co';
ALTER DATABASE postgres
  SET app.settings.service_role_key = '<your-service-role-key-from-supabase-dashboard-settings-api>';
```

Then verify:
```sql
SELECT current_setting('app.settings.supabase_url', true) AS url,
       current_setting('app.settings.service_role_key', true) IS NOT NULL AS has_key;
```

Note: the project's *other* trigger-callable functions (notify-card-alerts, notify-card-payments) use a different GUC pair (`app.supabase_functions_base_url` + `app.truelayer_cron_secret`). Phase 02 deliberately picked `app.settings.*` per the plan. If you'd rather unify on the existing names later, both the chat trigger and the trailing-summary cron function need their `current_setting()` calls updated.

Tracked as bug-480 in `.wolf/buglog.json`.

### 2. ⚠️ Redeploy `notify-goal-contribution` via Supabase CLI (~1 minute)

Three MCP `deploy_edge_function` attempts returned generic `InternalServerErrorException` for this function — likely because it imports `../_shared/auth.ts` and the MCP path resolution doesn't match the existing v10 deployment's expectations. The new chat-message function (no shared deps) deployed cleanly.

From project root:
```bash
npx supabase functions deploy notify-goal-contribution --project-ref inilmwnucqhxdnznlidt
```

The Supabase CLI handles shared deps via its own import map. After redeploy, contributions earmarked to a sub-goal will push "Sarah added £50 to Activities" instead of the generic "Sarah added £50 to the group goal!" (D-21).

Until then: contributions still push correctly, just without the sub-goal name. Non-blocking.

### 3. 🧪 Manual smoke test in the running Expo app (~10 minutes)

The hooks and screens passed jest, but **device behavior matters**:

- [ ] Open a goal you own → confirm `<SubGoalList>` renders under the progress bar with empty state
- [ ] (Pro account) Tap "+ Add sub-goal" → sheet opens → enter "Taxis" + target "£300" → save → sub-goal appears
- [ ] (Non-Pro account) Confirm the "+ Add sub-goal" button is NOT visible
- [ ] Open the contribution sheet → confirm `<SubGoalPicker>` chip row shows above Confirm
- [ ] Earmark a £10 contribution to "Taxis" → confirm both parent and sub-goal progress update
- [ ] Open a SHARED goal → confirm chat icon in header → tap → land on chat screen
- [ ] Send a message → confirm it appears immediately (optimistic) → second device confirms within ~2s
- [ ] (Non-Pro on a 50+ message goal) Scroll to top → confirm upsell card
- [ ] (Pro) Scroll to top → confirm NO upsell, full history loads
- [ ] Once GUCs are set (step 1), send a message → confirm other member gets a push
- [ ] Tap that push → confirm deep-link lands on the right chat screen

### 4. (Optional cleanups deferred to next phase)

- **`SubGoalBottomSheet` EDIT mode** — the component is CREATE-only. EDIT (passing an existing sub-goal id and prefilling fields to call `update_sub_goal`) was deferred — the plan only specced CREATE. Add when needed via small follow-up.
- **`router.push('/goal-chat/...' as any)` cast** in `app/(tabs)/goals/[id].tsx` — expo-router typed routes hadn't regenerated when 02-11 ran; the route file now exists, so the cast can be removed on next save+regenerate.
- **Sub-goal completion celebration** — flagged "open question" in CONTEXT.md `<specifics>`, deliberately NOT scheduled. Could reuse `DebtPaidCelebration` visual.

---

## What's in git

Nothing is committed yet. I deliberately left the working tree dirty so you can:
- Diff with `git status` / `git diff` to see exactly what changed before approving
- Stage selectively if you want to split into multiple commits
- Pick your own commit message style

Suggested grouping (4 commits):
1. `feat(goals/phase-02): schema — sub-goals + chat + dedup + RPCs` — supabase/migrations/2026051600000{0..3,5..8}*.sql
2. `feat(goals/phase-02): edge function for chat push fanout` — supabase/functions/notify-goal-chat-message/, supabase/functions/notify-goal-contribution/index.ts
3. `feat(goals/phase-02): RN — sub-goals + group chat + Pro gating` — all hooks/components/screens/lib changes
4. `chore(openwolf): anatomy + memory + cerebrum updates from phase 02` — .wolf/*

Or one big `feat(goals/phase-02): sub-goals + group chat` commit if you prefer atomic.

---

## Validation snapshot

```
typecheck (tsc --noEmit):     PASS (no errors)
jest:                          308/308 PASS across 29 suites
supabase security advisors:    0 critical or info warnings on Phase 02 objects
new RLS policies:              5 (goal_chat_messages × 3, goal_contributions_own_update, REVOKE-then-GRANT on RPCs)
new RPCs:                      4 (get_sub_goal_progress, goal_chat_fetch, create/update/delete_sub_goal, is_member_of_goal)
new triggers:                  4 (enforce_single_level_sub_goals, trigger_notify_goal_chat_message, trg_goal_contributions_sub_goal_followup, + pg_cron job)
new edge functions deployed:   1 (notify-goal-chat-message v1)
new edge functions queued:     1 (notify-goal-contribution — see item 2 above)
```

Coverage of CONTEXT.md decisions D-01..D-25:
- D-01..D-22 (in-scope): **all implemented**
- D-23..D-25 (out-of-scope reaffirmations): correctly NOT implemented

---

## Files referenced by this report

- Bug log: [.wolf/buglog.json](.wolf/buglog.json) (bug-480)
- Notes: [.planning/phases/02-sub-goals-group-chat-for-goals-pro/_morning-notes/](_morning-notes/)
- Context (locked decisions): [.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md](02-CONTEXT.md)
- All 16 PLAN.md files in this directory
- Architecture map: [graphify-out/GRAPH_REPORT.md](../../../graphify-out/GRAPH_REPORT.md)

Sleep well 🌙
