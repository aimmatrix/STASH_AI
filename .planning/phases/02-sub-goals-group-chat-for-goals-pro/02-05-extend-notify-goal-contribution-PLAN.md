---
phase: 02
plan: 05
type: execute
wave: 2
depends_on: ["02-02"]
files_modified:
  - supabase/functions/notify-goal-contribution/index.ts
autonomous: true
requirements: [D-21]
tags: [supabase, edge-function, push-notifications, sub-goals]
must_haves:
  truths:
    - "When a contribution has sub_goal_id non-null, the push body includes the sub-goal name (e.g. 'Sarah added £50 to Activities')"
    - "When sub_goal_id is null, the push body is unchanged from current behaviour"
  artifacts:
    - path: "supabase/functions/notify-goal-contribution/index.ts"
      provides: "Extended push body that includes sub-goal name when present"
      contains: "sub_goal_id"
  key_links:
    - from: "goal_contributions.sub_goal_id"
      to: "push notification body"
      via: "edge function joins goals on sub_goal_id to fetch the sub-goal name"
      pattern: "subGoalName"
---

<objective>
Extend the existing `notify-goal-contribution` edge function to include sub-goal context in the notification body when `sub_goal_id` is non-null (D-21). Body becomes "Sarah added £50 to Activities" instead of "Sarah added £50 to the group goal!" when the contribution is earmarked.

Purpose: Push notifications should reflect the new earmark dimension. Non-earmarked contributions retain their current copy verbatim.
Output: Edit one edge function file.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@supabase/functions/notify-goal-contribution/index.ts
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-02-earmark-schema-PLAN.md

<interfaces>
**Current behaviour:** body string is `${contributorName} added ${formattedAmount} to the group goal!` (line ~163 of `notify-goal-contribution/index.ts`).
**Current contribution SELECT:** `serviceClient.from('goal_contributions').select('id, goal_id, contributor_id, amount').eq('id', contributionId).eq('contributor_id', user.id)`.

**Sub-goal column:** `goal_contributions.sub_goal_id uuid references goals(id) on delete set null` (added in 02-02). When non-null, the referenced row's `goals.name` is the sub-goal name. The function already has `serviceClient` and can do a follow-up SELECT.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Extend contribution SELECT to include sub_goal_id and customise body</name>
  <files>supabase/functions/notify-goal-contribution/index.ts</files>
  <action>
Edit `supabase/functions/notify-goal-contribution/index.ts`:

**Change A — extend the contribution SELECT** (currently around line 55):
Replace
```typescript
.select('id, goal_id, contributor_id, amount')
```
with
```typescript
.select('id, goal_id, contributor_id, amount, sub_goal_id')
```

**Change B — after the existing contributor fetch and before building `messages` (i.e. between the current line `const formattedAmount = ...` and the `const messages = tokens.map(...)`) — insert a sub-goal name lookup:**

```typescript
        // Phase 02 D-21: when contribution is earmarked to a sub-goal,
        // include the sub-goal name in the notification body.
        let subGoalName: string | null = null;
        if (contribution.sub_goal_id) {
            const { data: subGoal } = await serviceClient
                .from('goals')
                .select('name')
                .eq('id', contribution.sub_goal_id)
                .maybeSingle();
            if (subGoal?.name && typeof subGoal.name === 'string') {
                subGoalName = subGoal.name.trim() || null;
            }
        }
```

**Change C — replace the body string in the `messages = tokens.map(...)` block:**

Replace the line
```typescript
            body: `${contributorName} added ${formattedAmount} to the group goal!`,
```
with
```typescript
            body: subGoalName
                ? `${contributorName} added ${formattedAmount} to ${subGoalName}`
                : `${contributorName} added ${formattedAmount} to the group goal!`,
```

Do not change anything else (CORS, auth, notification_sent_at claim, push_tokens fanout, payload `data` shape, return shape).
  </action>
  <verify>
    <automated>grep -q "sub_goal_id" supabase/functions/notify-goal-contribution/index.ts &amp;&amp; grep -q "subGoalName" supabase/functions/notify-goal-contribution/index.ts &amp;&amp; grep -q "added \${formattedAmount} to \${subGoalName}" supabase/functions/notify-goal-contribution/index.ts</automated>
  </verify>
  <done>The function selects `sub_goal_id`, looks up the sub-goal name when present, and uses the sub-goal name in the push body. Default body unchanged for null earmarks.</done>
</task>

</tasks>

<verification>
- Existing self-exclusion, dedup-on-notification_sent_at, and CORS logic untouched.
- Only the SELECT, the new lookup block, and the body string are changed.
</verification>

<success_criteria>
- `grep -c "sub_goal" supabase/functions/notify-goal-contribution/index.ts` returns ≥ 3.
- Function still compiles under Deno (no syntax errors).
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-05-SUMMARY.md`.
</output>
