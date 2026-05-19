---
phase: 02
plan: 09
type: execute
wave: 3
depends_on: []
files_modified:
  - lib/subscription.ts
autonomous: true
requirements: [D-12, D-13]
tags: [pro-gating, subscription, client]
must_haves:
  truths:
    - "lib/subscription.ts exports an async function canCreateSubGoal(): Promise<boolean> that returns true iff tier === 'pro'"
    - "lib/subscription.ts exports an async function canScrollFullChatHistory(): Promise<boolean> that returns true iff tier === 'pro'"
  artifacts:
    - path: "lib/subscription.ts"
      provides: "canCreateSubGoal, canScrollFullChatHistory helpers"
      contains: "export async function canCreateSubGoal"
  key_links:
    - from: "canCreateSubGoal"
      to: "getSubscriptionStatus"
      via: "reads { isPro }"
      pattern: "getSubscriptionStatus"
---

<objective>
Extend `lib/subscription.ts` with two new helpers that gate the new Pro surfaces in this phase:

- `canCreateSubGoal()` — client-side check before showing the "+ Add sub-goal" button (D-12). The server-side check in `create_sub_goal` RPC remains the enforcement boundary.
- `canScrollFullChatHistory()` — client-side check before rendering the "Load older messages" affordance (D-13). The server-side cap in `goal_chat_fetch` RPC remains the enforcement boundary.

Purpose: UX nicety — hide affordances non-Pro users cannot use.
Output: Two additions to one existing file.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@lib/subscription.ts

<interfaces>
**Existing `lib/subscription.ts` shape** (from grep — lines 198, 753, 768):
- `export async function getSubscriptionStatus(options?: SubscriptionStatusOptions): Promise<SubscriptionStatus>` — returns `{ isPro, ... }`.
- `export async function canCreatePot(userId: string): Promise<boolean>` and `canCreateGoal(userId: string): Promise<boolean>` — pattern to mirror (call `getSubscriptionStatus()`, return immediately for Pro, otherwise do count-based check).

For the new helpers there is no count limit — Pro alone is the gate.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add canCreateSubGoal and canScrollFullChatHistory helpers</name>
  <files>lib/subscription.ts</files>
  <action>
Open `lib/subscription.ts`. After the existing `canCreateGoal` function (around line 778), append the following two new exports. Do not modify any existing code.

```typescript

// ─── Phase 02: Sub-goals + Group Chat Pro gates ──────────────────────────────

/**
 * Phase 02 D-12 — Pro gate for sub-goal creation.
 *
 * The server enforces the same check inside the create_sub_goal RPC (raises
 * 'pro_required'). This client helper is for hiding the "+ Add sub-goal"
 * affordance from non-Pro users; do NOT rely on it as the security boundary.
 */
export async function canCreateSubGoal(): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  return isPro;
}

/**
 * Phase 02 D-13 — Pro gate for the chat scroll-back journal.
 *
 * Non-Pro members see only the most recent 50 messages, enforced server-side
 * by goal_chat_fetch. This client helper is for hiding the "load older" CTA
 * and showing the upsell card; do NOT rely on it as the security boundary.
 */
export async function canScrollFullChatHistory(): Promise<boolean> {
  const { isPro } = await getSubscriptionStatus();
  return isPro;
}
```
  </action>
  <verify>
    <automated>grep -q "export async function canCreateSubGoal" lib/subscription.ts &amp;&amp; grep -q "export async function canScrollFullChatHistory" lib/subscription.ts</automated>
  </verify>
  <done>Both new helpers exported. No existing function changed.</done>
</task>

</tasks>

<verification>
- Two new exports present in `lib/subscription.ts`.
- Both call `getSubscriptionStatus()` and return its `isPro`.
</verification>

<success_criteria>
- `grep -c "canCreateSubGoal\|canScrollFullChatHistory" lib/subscription.ts` returns >= 2.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-09-SUMMARY.md`.
</output>
