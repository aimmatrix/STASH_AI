# STASH AI — Roadmap

## Phase 1: Shake Improvements
**Status:** in-progress
**Goal:** Improve shake-to-log-expense reliability and intentionality.

## Phase 2: Sub-goals + Group Chat for Goals (Pro)

**Status:** proposed
**Date proposed:** 2026-05-16
**Goal:** Let Pro users break goals into flexible-earmark sub-goals (e.g. "Trip to Spain" → Taxi, Food, Activities) and give shared-goal members a real-time group chat for planning and journaling.
**Decisions doc:** `.planning/notes/goals-subgoals-and-chat-decisions.md`

### Scope

1. **Sub-goals** (Pro-create, all-view-and-contribute):
   - Pro users can attach named sub-goals with optional advisory targets to any owned or shared goal.
   - Sub-goals are flexible earmarks — they do not have to sum to the parent target.
   - Contributions can be earmarked to a sub-goal or land on the parent goal unallocated.
   - Non-Pro members of a shared goal can view sub-goals and earmark their contributions; they cannot create sub-goals.

2. **Group chat** (free for all shared-goal members):
   - Chat icon in the shared-goal header opens a group chat screen scoped to that goal.
   - Pure text messages only — no system event auto-posts.
   - All current members can send and receive messages in real time.

3. **Pro-gated chat journal:**
   - Pro users get full scroll-back history.
   - Non-Pro members see a limited recent window (last 50 messages — see CONTEXT.md D-08).

4. **Push notifications:**
   - Contribution events on a shared goal fire push notifications to other members.
   - New chat messages fire push notifications to other members (with reasonable batching).

### Out of scope (deferred / future seeds)

- System event auto-posts inside chat
- Chat export, search, summarization (see `.planning/seeds/goal-chat-export-and-search.md`)
- Voting / governance on sub-goal changes
- Sub-goals on debts or budgets (this phase = goals only)

### Success criteria

- A Pro user can create a sub-goal under any goal they own or co-own, with name and optional target.
- An earmarked contribution to a sub-goal updates both that sub-goal's progress and the parent goal's total.
- A non-Pro member of a shared goal can view and earmark contributions to existing sub-goals.
- Two members of a shared goal can exchange chat messages in real time and see each other's messages within ~2 seconds.
- A Pro member can scroll back through the full chat history; a non-Pro member sees only the recent 50 messages.
- A contribution by member A on a shared goal triggers a push notification to other members within ~10 seconds.

### Plans (16 plans, 6 waves)

**Wave 1 — data schema (parallel):**
- [ ] 02-01-sub-goals-schema-PLAN.md — goals.parent_goal_id + single-level nesting trigger
- [ ] 02-02-earmark-schema-PLAN.md — goal_contributions.sub_goal_id + get_sub_goal_progress RPC
- [ ] 02-03-chat-schema-PLAN.md — goal_chat_messages table + RLS + realtime publication + goal_chat_fetch RPC (Pro cap)

**Wave 2 — server logic (parallel within wave, depend on Wave 1):**
- [ ] 02-04-notify-goal-chat-edge-function-PLAN.md — notify-goal-chat-message edge function + 30s batch dedup trigger
- [ ] 02-05-extend-notify-goal-contribution-PLAN.md — push body includes sub-goal name on earmarked contributions
- [ ] 02-06-sub-goal-rpcs-PLAN.md — create/update/delete sub-goal RPCs with server-side Pro gate

**Wave 3 — client data layer (depends on Waves 1+2):**
- [ ] 02-07-use-sub-goals-hook-PLAN.md — useSubGoals hook with realtime + mutations
- [ ] 02-08-use-goal-chat-hook-PLAN.md — useGoalChat hook with pagination + optimistic send + realtime
- [ ] 02-09-extend-subscription-PLAN.md — canCreateSubGoal + canScrollFullChatHistory helpers

**Wave 4 — UI (depends on Wave 3):**
- [ ] 02-10-sub-goal-bottom-sheet-PLAN.md — SubGoalBottomSheet component
- [ ] 02-11-goal-detail-integration-PLAN.md — chat icon in header + SubGoalList beneath progress bar
- [ ] 02-13-goal-chat-screen-PLAN.md — app/goal-chat/[id].tsx screen + Stack registration
- [ ] 02-14-goals-list-sub-goal-indicator-PLAN.md — filter sub-goals out of top-level list + badge on parent rows

**Wave 5 — UI continuation (touches goal detail again):**
- [ ] 02-12-sub-goal-picker-in-contribution-PLAN.md — SubGoalPicker chip row in contribution sheet + add_shared_goal_contribution extension
- [ ] 02-15-chat-tap-deep-link-PLAN.md — handleTypedNotificationTap branch for goal_chat_message

**Wave 6 — final docs (depends on all):**

- [ ] 02-16-openwolf-docs-update-PLAN.md — anatomy.md + cerebrum.md + memory.md final updates
