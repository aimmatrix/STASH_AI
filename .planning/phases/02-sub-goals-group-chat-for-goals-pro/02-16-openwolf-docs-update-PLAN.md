---
phase: 02
plan: 16
type: execute
wave: 6
depends_on: ["02-01", "02-02", "02-03", "02-04", "02-05", "02-06", "02-07", "02-08", "02-09", "02-10", "02-11", "02-12", "02-13", "02-14", "02-15"]
files_modified:
  - .wolf/anatomy.md
  - .wolf/cerebrum.md
  - .wolf/memory.md
autonomous: true
requirements: []
tags: [meta, docs, openwolf, cerebrum]
must_haves:
  truths:
    - ".wolf/anatomy.md has entries for every new file created in plans 02-01..02-15"
    - ".wolf/cerebrum.md has new Key Learnings describing the sub-goals + chat infrastructure"
    - ".wolf/memory.md has a session-end summary for phase 02"
  artifacts:
    - path: ".wolf/anatomy.md"
      provides: "anatomy entries for new hooks, components, edge function, migrations, screen"
      contains: "useSubGoals.ts"
    - path: ".wolf/cerebrum.md"
      provides: "Phase 02 stack learnings (sub-goal earmark model, chat infra, server-side Pro gates)"
      contains: "Sub-goals + Group Chat stack"
  key_links:
    - from: "anatomy.md"
      to: "new files"
      via: "one entry per file with 2-3 line description + token estimate"
      pattern: "useSubGoals.ts"
---

<objective>
Final-step OpenWolf housekeeping. Update `.wolf/anatomy.md` with entries for every new file. Update `.wolf/cerebrum.md` with a "Sub-goals + Group Chat stack (2026-05-16)" Key Learning summarising the architecture. Append a session summary to `.wolf/memory.md`.

This plan implements no D-XX requirements — D-23/D-24/D-25 are out-of-scope reaffirmations (chat system messages, chat export/search/AI, sub-goals on debts/budgets/pots), NOT implementation requirements. The plan exists purely to keep OpenWolf docs current per the project's CLAUDE.md mandate.

Purpose: OpenWolf protocol mandates that anatomy/cerebrum/memory stay current — see CLAUDE.md.
Output: Three doc-file edits.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.wolf/anatomy.md
@.wolf/cerebrum.md
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add anatomy entries for every new file</name>
  <files>.wolf/anatomy.md</files>
  <action>
Open `.wolf/anatomy.md`. Locate the section headers for each affected directory and add new lines following the existing format `- \`filename\` — 2-3 line description (~XXXX tok)`.

Append entries for each of these files (each in its directory's section):

**Migrations (`## supabase/migrations/`):**
- `20260516000000_sub_goals_schema.sql` — Adds goals.parent_goal_id self-ref + idx_goals_parent_goal_id index + enforce_single_level_sub_goals trigger function so sub-goals cannot themselves have sub-goals. Phase 02 D-01/D-03/D-04.
- `20260516000001_goal_contribution_earmarks.sql` — Adds goal_contributions.sub_goal_id (nullable, ON DELETE SET NULL) + get_sub_goal_progress RPC returning derived current_amount per sub-goal (sum-on-read; SECURITY DEFINER w/ internal authorisation). Phase 02 D-05/D-06.
- `20260516000002_goal_chat_messages.sql` — goal_chat_messages table + RLS (member SELECT/INSERT, sender DELETE within 5 min, no UPDATE) + supabase_realtime publication membership + goal_chat_fetch RPC returning JSONB { messages, capped } and capping non-Pro at 50 rows. Phase 02 D-07/D-08/D-09/D-13.
- `20260516000003_chat_notification_dedup.sql` — goal_chat_notification_dedup table (with previously_pushed_count) + AFTER INSERT trigger on goal_chat_messages using pg_net.http_post to invoke notify-goal-chat-message edge function on every insert. Phase 02 D-19/D-20.
- `20260516000004_sub_goal_rpcs.sql` — is_member_of_goal helper + create_sub_goal (Pro-gated server-side via profiles.is_pro → raises 'pro_required') + update_sub_goal (Pro-gated) + delete_sub_goal (member-only, NOT Pro-gated). Phase 02 D-02/D-12.
- `20260516000005_contribution_sub_goal_followup.sql` — BEFORE UPDATE trigger on goal_contributions guarding sub_goal_id mutations: only by the contributor, only within 60s of created_at, only NULL→non-NULL, and only when the new sub-goal belongs to the same parent. Enables a safe client-side follow-up UPDATE after add_shared_goal_contribution returns. Phase 02 D-18 (revision).
- `20260516000006_chat_notification_trailing_summary.sql` — pg_cron job (every minute) + chat_notification_trailing_summary() SQL function. Sends "+N more messages" follow-up pushes for windows where messages accumulated after the last push and the window has been quiet for >30s. Fails loudly if pg_cron is not enabled. Phase 02 D-20 trailing-summary correctness.

**Edge Functions (`## supabase/functions/notify-goal-chat-message/`):**
- `index.ts` — Sends batched Expo pushes when goal_chat_messages rows arrive. Two branches: (a) per-message (in-function dedup using 30-second window in goal_chat_notification_dedup; suppresses subsequent messages, resets counters on push); (b) trailing-summary (called by pg_cron with trailing_dedup_id + extra_count, sends "+N more" follow-up push). Sender excluded; payload type='goal_chat_message'. Phase 02 D-19/D-20/D-22.

**Hooks (`## hooks/`):**
- `useSubGoals.ts` — Loads sub-goals via get_sub_goal_progress RPC, subscribes to postgres_changes on goals filtered by parent_goal_id AND goal_contributions filtered by goal_id, exposes create/update/remove that call the matching RPCs and refetch on success. Emits `sub_goal_changed` on the goals event bus.
- `useGoalChat.ts` — Calls goal_chat_fetch for paginated history (server returns JSONB { messages, capped }; non-Pro server-capped at 50, 200 page-size for Pro), subscribes to postgres_changes INSERT+DELETE on goal_chat_messages filtered by goal_id only while mounted (D-11), send() does direct insert with optimistic prepend (BEFORE awaiting network), loadOlder() pages with p_before_ts cursor. Exposes `capped` flag for UI upsell gating.

**Components (`## components/`):**
- `SubGoalBottomSheet.tsx` — forwardRef BottomSheet (open/close) for adding a sub-goal. Two fields: Name (required, max 80 chars), Target (optional, ≥0). Pro errors → friendly alert. Mirrors GoalBottomSheet styling minus emoji picker / date / shared toggle. Phase 02 D-17.
- `SubGoalList.tsx` — Inline list of sub-goals beneath the parent progress bar on the goal detail screen. Per-row name + current/target + mini progress bar. Pro users see a dashed "+ Add sub-goal" CTA that opens SubGoalBottomSheet. Phase 02 D-16.
- `SubGoalPicker.tsx` — Horizontal scrolling chip selector. Default chip "All goal" (sub_goal_id=null); each additional chip is a sub-goal. Used inside the contribution sheet. Not Pro-gated — any member can earmark. Phase 02 D-18/D-14.

**Routes (`## app/goal-chat/`):**
- `[id].tsx` — Group chat screen. Inverted FlatList; iMessage-style bubbles (own = #10B981, others = #1F2937 w/ first-name + initials avatar); composer with Send; KeyboardAvoidingView. Pro upsell card rendered as ListFooterComponent ONLY when canScrollFullChatHistory() resolves false AND useGoalChat().capped===true (capped is server-derived; never appears on small goals). Empty state copy "Be the first to say something about <goalName>." Exports deriveDisplayName + deriveInitials for testing. Phase 02 D-15.

**Tests (`## __tests__/`):**
- `goalChatScreen.test.tsx` — jest + @testing-library/react-native tests for GoalChatScreen: own vs other bubble alignment, upsell visibility under capped=true/false and Pro/non-Pro, empty-state copy, send-error rollback restores input. Phase 02 plan 02-13.

For files **modified** (not created) — `app/_layout.tsx`, `app/(tabs)/goals/[id].tsx`, `app/(tabs)/goals/index.tsx`, `hooks/useGoals.ts`, `lib/subscription.ts`, `lib/goals.ts`, `supabase/functions/notify-goal-contribution/index.ts` — find the existing anatomy entry and append a 1-line note at the END of the description (do NOT replace the existing description):
- e.g. for `useGoals.ts`: `... (Phase 02: now filters parent_goal_id IS NULL on top-level fetches and returns subGoalCounts.)`
- for `lib/subscription.ts`: `... (Phase 02: adds canCreateSubGoal + canScrollFullChatHistory helpers.)`
- for `app/_layout.tsx`: `... (Phase 02: registers goal-chat/[id] Stack screen and routes type='goal_chat_message' taps to /goal-chat/{goal_id}.)`
- for `app/(tabs)/goals/[id].tsx`: `... (Phase 02: chat icon in shared header → /goal-chat/{id}; SubGoalList rendered under progress bar in both renderers; SubGoalPicker wired into contribution sheet; shared path uses follow-up UPDATE for sub_goal_id earmark.)`
- for `app/(tabs)/goals/index.tsx`: `... (Phase 02: sub-goal count badge per parent goal row.)`
- for `supabase/functions/notify-goal-contribution/index.ts`: `... (Phase 02 D-21: push body includes sub-goal name when contribution is earmarked.)`
- for `lib/goals.ts`: `... (Phase 02: GoalsChangedReason type exported and 'sub_goal_changed' added to the union.)`

Token estimates can be left as `(~?? tok)` or omitted on the new entries — anatomy.md tolerates either.
  </action>
  <verify>
    <automated>grep -q "useSubGoals.ts" .wolf/anatomy.md &amp;&amp; grep -q "useGoalChat.ts" .wolf/anatomy.md &amp;&amp; grep -q "SubGoalBottomSheet.tsx" .wolf/anatomy.md &amp;&amp; grep -q "notify-goal-chat-message" .wolf/anatomy.md &amp;&amp; grep -q "goal_chat_messages.sql" .wolf/anatomy.md &amp;&amp; grep -q "trailing_summary" .wolf/anatomy.md</automated>
  </verify>
  <done>Anatomy has entries for every new file and notes on modified-file additions.</done>
</task>

<task type="auto">
  <name>Task 2: Add Key Learning to cerebrum and append session memory</name>
  <files>.wolf/cerebrum.md, .wolf/memory.md</files>
  <action>
**Edit `.wolf/cerebrum.md`** — append a new bullet at the end of the `## Key Learnings` section:

```
- **Sub-goals + Group Chat stack (2026-05-16)** — Pro feature on top of the existing goals subsystem. Sub-goals are rows on the same `goals` table via a self-referencing `parent_goal_id` (migration `20260516000000_sub_goals_schema.sql`); single-level nesting enforced by the `enforce_single_level_sub_goals` BEFORE INSERT/UPDATE trigger. Earmarks live as `goal_contributions.sub_goal_id` (nullable, `ON DELETE SET NULL`); sub-goal `current_amount` is DERIVED via the `get_sub_goal_progress(p_parent_goal_id)` RPC (sum-on-read; SECURITY DEFINER with internal authorisation). Sub-goal mutations go through three RPCs — `create_sub_goal`, `update_sub_goal`, `delete_sub_goal` — that raise `'pro_required'` server-side (D-12) by reading `profiles.is_pro` (the same source of truth used by `requireProUser` elsewhere). `add_shared_goal_contribution` is NOT redefined — to avoid risk of regressing its existing multi-step body, the contribution earmark is applied by a client-side FOLLOW-UP `UPDATE` after the RPC returns, guarded by a BEFORE UPDATE trigger on `goal_contributions` (`20260516000005_contribution_sub_goal_followup.sql`) that allows `sub_goal_id` to be set only by the contributor, only within 60s of `created_at`, only NULL→non-NULL, and only when the sub-goal belongs to the same parent. **Group chat:** `goal_chat_messages` (id, goal_id, sender_id, body 1-2000 chars, created_at) with RLS allowing parent-goal members to SELECT/INSERT, sender to DELETE within 5 minutes (lightweight unsend), no UPDATE. Realtime infra is `postgres_changes` (D-10, rejected Broadcast) — the table is added to the `supabase_realtime` publication; client subscribes only while the chat screen is mounted (D-11). Pro history cap (D-13) is enforced inside `goal_chat_fetch(p_goal_id, p_before_ts)` — non-Pro callers see ONLY the most recent 50 messages no matter what cursor they pass. The RPC returns JSONB `{messages, capped}` where `capped=true` iff the cap is BITING (non-Pro AND >50 total). The client renders the upsell card only when `capped===true` — never on small goals — fixing the "12-message goal shows upsell" gap. **Push notifications:** `notify-goal-chat-message` edge function with a 30-second per-(sender, goal) batching window backed by the `goal_chat_notification_dedup` table (which now tracks `previously_pushed_count` alongside `message_count`). The trigger fires on EVERY insert via `pg_net.http_post`; dedup happens INSIDE the edge function — first message in a window triggers a push, subsequent messages within 30s suppress and increment. A pg_cron job (`chat_notification_trailing_summary`, every minute) compares `message_count vs previously_pushed_count` and fires a "+N more messages" follow-up push when the window has been quiet for >30s — closes the "burst-then-silence" gap where messages #2..#N would otherwise be invisible until the app opens. Sender excluded from fanout (D-22). `notify-goal-contribution` now includes the sub-goal name in push bodies when `sub_goal_id` is non-null (D-21). Push payload discriminator `data.type='goal_chat_message'` is routed by `handleTypedNotificationTap` in `app/_layout.tsx` to `/goal-chat/{goal_id}` (cold-start `Linking.openURL('stashai://goal-chat/...')` fallback). **GUC requirement** — every notify-* trigger that uses pg_net reads `app.settings.supabase_url` and `app.settings.service_role_key`. They are provisioned per-database via `ALTER DATABASE postgres SET ...` (see Phase 02 plan 02-04 Task 0 checkpoint). Triggers WARN (don't error) if unset. Client hooks: `useSubGoals(parentGoalId)` and `useGoalChat(goalId)` — both follow the realtime-backstop pattern from `useGoals.ts`. `useGoalChat` exposes the `capped` flag from the RPC payload and prepends optimistic messages BEFORE awaiting the network insert. UI: chat icon in shared-goal header on `app/(tabs)/goals/[id].tsx` (the dispatcher at line 127 ensures personal goals route to a different renderer, so the chat icon's mere placement in `SharedGoalDetailScreen` is sufficient — no runtime `is_shared` check needed). Inline `SubGoalList` below the parent progress bar in BOTH renderers (exactly 2 occurrences); "+ Add sub-goal" CTA visible only to Pro (via `canCreateSubGoal()`). `SubGoalPicker` chip row in the contribution sheet (NOT Pro-gated — any member can earmark, D-14). New screen `app/goal-chat/[id].tsx` uses inverted FlatList, iMessage bubbles (#10B981 own / #1F2937 other), first-NAME only display for non-own messages (split on whitespace, take first token), Send button, KeyboardAvoidingView, and renders the Pro upsell card as `ListFooterComponent` when `capped && !canScrollFullChatHistory()`. Out of scope (deferred): system-event auto-posts in chat (D-23), chat export/search/AI summary (D-24, seed `.planning/seeds/goal-chat-export-and-search.md`), sub-goals on debts/budgets/pots (D-25), per-user notification mute, voting on sub-goal changes, sub-sub-goals.
```

**Edit `.wolf/memory.md`** — append a session summary line per the OpenWolf protocol:

```
| HH:MM | Phase 02 plans 02-01..02-16 executed end-to-end | supabase/migrations/2026051600000{0..6}_*.sql, supabase/functions/notify-goal-chat-message/, hooks/useSubGoals.ts, hooks/useGoalChat.ts, components/SubGoal{BottomSheet,List,Picker}.tsx, app/goal-chat/[id].tsx, __tests__/goalChatScreen.test.tsx, plus edits to useGoals/_layout/goal-detail/goals-index/subscription/goals/notify-goal-contribution | sub-goals + group chat feature live | ~?? tokens |
```

(Use the actual HH:MM at edit time; token estimate is fine as "~??".)

Also append a 1-line section "## Session 2026-05-16 — Phase 02 ship" with: goals delivered (sub-goals + chat), known follow-ups (DESIGN-QC of the chat screen on real devices, soak-test the 30s batching + trailing-summary cron against real traffic, audit Atlas system prompt for any "goal" assumptions that no longer hold when sub-goals exist).
  </action>
  <verify>
    <automated>grep -q "Sub-goals + Group Chat stack" .wolf/cerebrum.md &amp;&amp; grep -q "Phase 02" .wolf/memory.md</automated>
  </verify>
  <done>Cerebrum Key Learnings bullet added; memory.md has the session entry and summary.</done>
</task>

</tasks>

<verification>
- All three OpenWolf docs updated.
- Cerebrum entry covers every architectural decision from CONTEXT.md (D-XX traceability), including the revisions: capped flag, in-function dedup, trailing-summary cron, follow-up UPDATE trigger, first-name display.
</verification>

<success_criteria>
- `grep -c "Phase 02" .wolf/anatomy.md` returns >= 5.
- `grep -c "Sub-goals + Group Chat stack" .wolf/cerebrum.md` returns 1.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-16-SUMMARY.md` capturing the closing state of the phase.
</output>
