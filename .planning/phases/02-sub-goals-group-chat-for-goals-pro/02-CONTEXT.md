# Phase 02: Sub-goals + Group Chat for Goals (Pro) — Context

**Gathered:** 2026-05-16
**Status:** Ready for planning
**Source:** gsd-explore session + graphify architecture mapping

<domain>
## Phase Boundary

Add two new Pro-flavored capabilities to the existing goals feature:

1. **Sub-goals** — Pro users can attach named planning "buckets" with optional advisory targets to any goal they own or co-own. Sub-goals are flexible earmarks: contributions can be earmarked to a specific sub-goal OR land on the parent goal unallocated. Sub-goals do NOT have to sum to the parent target. Non-Pro members of a shared goal can view and contribute to sub-goals (but not create them).

2. **Group chat for shared goals** — every member of a shared goal (regardless of plan) can send/receive real-time text messages on a per-goal chat channel. Pro members get full scroll-back; non-Pro members see only the recent 50 messages. New chat messages fire push notifications to other members.

Push notifications also fire on contribution events on shared goals.

No new payment flows, no AI features in this phase. Pure data + UI + realtime + push.

</domain>

<decisions>
## Implementation Decisions

### Data Model — Sub-goals
- **D-01:** Sub-goals live as **rows on the existing `goals` table** via a self-referencing nullable column `parent_goal_id uuid references goals(id) on delete cascade`. No separate `sub_goals` table.
  *Rationale:* Reuses all existing RLS, contribution, withdrawal, payout, invite, realtime, and notification machinery. Avoids duplicating concepts.
- **D-02:** Parent goal target stays the source of truth. Sub-goal `target_amount` is **advisory** — it does not have to sum to the parent target. UI may show a warning when sub-goal sum exceeds parent target, but the data layer does not enforce it.
- **D-03:** Only the parent goal participates in shared-goal mechanics (`goal_contributors`, invite codes, payouts). Sub-goals are scoped to the parent and inherit access via `parent_goal_id`. A sub-goal is visible to anyone who can see its parent.
- **D-04:** Sub-goals cannot themselves have sub-goals (single level of nesting). Enforced via check constraint: `parent_goal_id is null OR (select parent_goal_id from goals where id = parent_goal_id) is null`.

### Data Model — Contribution Earmarks
- **D-05:** Add nullable `sub_goal_id uuid references goals(id) on delete set null` to the existing `goal_contributions` table. `null` = unallocated parent contribution. No new `goal_contribution_allocations` table.
  *Rationale:* Cheapest schema change; preserves contribution history; null-safe (sub-goal deletion does not lose the contribution amount).
- **D-06:** Sub-goal `current_amount` is **derived** (sum of `goal_contributions.amount` where `sub_goal_id = this`). Maintained the same way parent `current_amount` is (RPC or trigger — match existing pattern in `20260409000000_shared_goals.sql` or successor migration).

### Data Model — Group Chat
- **D-07:** New table `goal_chat_messages` with columns: `id uuid pk`, `goal_id uuid not null references goals(id) on delete cascade`, `sender_id uuid not null references auth.users(id)`, `body text not null check (length(body) between 1 and 2000)`, `created_at timestamptz default now()`.
- **D-08:** Non-Pro members of a shared goal receive only the **most recent 50 messages**. Pro members receive the full history. Threshold enforced at fetch time via RPC (`goal_chat_fetch(goal_id, before_ts)`) that checks the caller's subscription tier server-side.
- **D-09:** RLS on `goal_chat_messages`: members of the parent `goals` row (via `goal_contributors` for shared goals, or owner for solo goals) can SELECT and INSERT. Sender of a message can DELETE within 5 minutes of `created_at` (lightweight unsend). UPDATE is denied.

### Chat Infra
- **D-10:** Use **Supabase Realtime `postgres_changes`** on `goal_chat_messages` filtered by `goal_id`. Matches the existing precedent in `hooks/useGoals.ts` (postgres_changes on `goals + goal_contributors + goal_contributions`) and `hooks/useSharedGoalPayouts.ts`. Reuses RLS for authorization — no separate channel auth to manage.
  *Rejected:* `Broadcast` channels would require parallel writes to a persistence table plus separate channel auth keyed off goal membership churn. Two paths = more failure modes. `postgres_changes` latency is acceptable for chat at 2–10 members.
- **D-11:** Client subscribes to `postgres_changes` on `goal_chat_messages` filtered by `goal_id=eq.{currentGoalId}` only when the chat screen is mounted. Unsubscribe on unmount. No background subscription.

### Pro Gating
- **D-12:** Sub-goal creation Pro-gated via `getSubscriptionStatus()` in `lib/subscription.ts`. Add `canCreateSubGoal(): boolean` returning `tier === 'pro'`. Wire into the create-sub-goal entry points (UI button + server-side check in the create RPC).
- **D-13:** Chat journal access Pro-gated via the same `getSubscriptionStatus()` chokepoint. The `goal_chat_fetch` RPC checks `auth.uid()`'s subscription tier and caps the result to 50 rows for non-Pro.
- **D-14:** Sending chat messages, viewing recent messages, viewing sub-goals, contributing to sub-goals: **NOT** Pro-gated. Free for any shared-goal member.

### UX Placement
- **D-15:** Chat icon: in the shared-goal header on `app/(tabs)/goals/[id].tsx`, right of the title. Tap navigates to a new screen `app/goal-chat/[id].tsx`. Solo goals (non-shared) do NOT show the chat icon.
- **D-16:** Sub-goals: rendered inline on `app/(tabs)/goals/[id].tsx` below the parent progress bar, as an expandable list. Each sub-goal row shows: name, current/target amount, mini progress bar. Pro users see a "+ Add sub-goal" button at the end of the list; non-Pro users do not.
- **D-17:** Sub-goal create flow: bottom sheet (`components/SubGoalBottomSheet.tsx`), modeled on `components/GoalBottomSheet.tsx`. Fields: name (required), target amount (optional). No date, no shared-toggle (inherits from parent).
- **D-18:** Contributing to a sub-goal: when adding savings on the parent goal screen, the contribution sheet shows a sub-goal picker (optional). Default = unallocated (no sub-goal selected). Non-Pro members see and can use this picker for existing sub-goals.

### Push Notifications
- **D-19:** New chat message → push notification to all other members of the parent goal. Edge function `notify-goal-chat-message`, modeled on the existing `notify-goal-contribution`. Triggered by a Postgres trigger on `INSERT` to `goal_chat_messages`.
- **D-20:** Batching: if multiple messages from the same sender to the same goal arrive within 30 seconds, collapse into a single notification ("Sarah sent 3 messages to Trip to Spain"). Implemented server-side in the edge function with a short Redis-or-Postgres-table-backed dedup window (use Postgres for simplicity — no Redis dependency).
- **D-21:** Contribution events already fire `notify-goal-contribution`. Extend that function to include sub-goal context in the notification text when `sub_goal_id` is non-null ("Sarah added £50 to Activities" instead of "Sarah added £50").
- **D-22:** Push notifications do NOT fire for the sender's own actions.

### Out-of-Scope Reaffirmed
- **D-23:** No system-event auto-posts in chat (no "Sarah joined", no "Tom contributed £50"). Activity is push-notification-only.
- **D-24:** No chat export, no search, no AI summarization (deferred — see seed `.planning/seeds/goal-chat-export-and-search.md`).
- **D-25:** No sub-goals on debts, budgets, pots — goals only.

### Claude's Discretion
- Exact React Native component structure (list virtualization choice for chat, keyboard handling, etc.) — follow patterns in `components/ConversationDrawer.tsx` and existing goal screens.
- Notification payload format details — match existing `notify-goal-contribution` payload shape.
- Migration ordering and column types where not explicitly specified — follow patterns in `supabase/migrations/20260409000000_shared_goals.sql`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture / Decisions
- `.planning/notes/goals-subgoals-and-chat-decisions.md` — original exploration decisions
- `graphify-out/GRAPH_REPORT.md` — architecture map; god nodes; surprising connections informing data-model and infra choices
- `.planning/research/questions.md` — Q1 (chat infra) resolved as `postgres_changes` per D-10

### Existing goal infrastructure (must integrate with)
- `app/(tabs)/goals/index.tsx` — goals list screen (add sub-goal indicators)
- `app/(tabs)/goals/[id].tsx` — goal detail (add chat icon header + inline sub-goals)
- `app/(tabs)/goals/new.tsx` — new goal flow (no change for this phase)
- `components/GoalBottomSheet.tsx` — pattern for new `SubGoalBottomSheet.tsx`
- `hooks/useGoals.ts` — realtime subscription precedent (`postgres_changes` on goals + contributors + contributions)
- `hooks/useSharedGoalPayouts.ts` — second realtime precedent
- `supabase/migrations/20260409000000_shared_goals.sql` — original goals + sharing schema and RLS patterns
- `supabase/migrations/20260514000000_shared_goal_payouts.sql` — recent RLS / RPC pattern reference
- `supabase/functions/notify-goal-contribution/index.ts` — template for the new `notify-goal-chat-message` edge function
- `supabase/functions/notify-goal-invite/index.ts` — second notification function reference

### Pro gating
- `lib/subscription.ts` — `getSubscriptionStatus()` chokepoint; add `canCreateSubGoal()` here

### Chat UI reference (different domain but similar bottom-sheet/list patterns)
- `components/ConversationDrawer.tsx` — Existing AI chat drawer; NOT a chat infra reference, but useful for keyboard handling and message list patterns

</canonical_refs>

<specifics>
## Specific Ideas

- Sub-goal completion celebration: reuse `components/DebtPaidCelebration.tsx` styling (different name but same visual treatment) — open question, planner may decide to defer to a polish task.
- Chat message text styling: standard iMessage-style bubbles, sender on right (white-on-green for own messages), others on left (grey). No avatars in MVP — sender's first name + initials avatar circle.
- Empty state for chat: friendly "Be the first to say something about [goal name]" copy.
- When non-Pro user hits the 50-message scroll cap: show an inline upsell card ("Upgrade to Pro to read older messages") at the top of the scrollback list.

</specifics>

<deferred>
## Deferred Ideas

- System event auto-posts in chat (rejected for v1 — push only)
- Chat export / search / AI summary (seed planted)
- Sub-goals on debts/budgets/pots
- Vote/governance for shared-goal sub-goal changes
- Sub-goal-of-a-sub-goal (only one level of nesting in v1)
- Message reactions, threading, attachments
- Per-user notification mute for noisy goals (post-MVP)

</deferred>

---

*Phase: 02-sub-goals-group-chat-for-goals-pro*
*Context gathered: 2026-05-16 via gsd-explore + graphify*
