---
phase: 02
plan: 14
type: execute
wave: 4
depends_on: ["02-01"]
files_modified:
  - app/(tabs)/goals/index.tsx
  - hooks/useGoals.ts
autonomous: true
requirements: [D-16]
tags: [ui, goals-list, sub-goals-indicator]
must_haves:
  truths:
    - "Goals list shows a small badge or count next to each parent goal indicating sub-goal count when > 0"
    - "Sub-goals themselves are NOT rendered as top-level rows in the goals list"
    - "BOTH the owned-goals query AND the joined-shared-goals query in useGoals filter out parent_goal_id IS NOT NULL"
  artifacts:
    - path: "hooks/useGoals.ts"
      provides: "Filter out rows where parent_goal_id IS NOT NULL from BOTH top-level queries in useGoals"
      contains: "parent_goal_id"
    - path: "app/(tabs)/goals/index.tsx"
      provides: "Sub-goal count badge per parent goal row"
      contains: "subGoalCount"
  key_links:
    - from: "useGoals select"
      to: "goals table"
      via: "additional filter .is('parent_goal_id', null) on BOTH queries"
      pattern: "is\\('parent_goal_id', null\\)"
---

<objective>
Two small fixes for the goals list:

1. **Don't render sub-goals as top-level rows.** `useGoals` currently selects from `goals` for the viewer's owned/joined goals. Add `.is('parent_goal_id', null)` to BOTH the owned-goals query AND the joined-shared-goals query so sub-goals never appear as siblings of their parent on the list.
2. **Add a sub-goal count indicator** on each parent goal row in the list. A small pill/badge "N sub-goals" below the goal name.

Purpose: The list must remain a list of TOP-LEVEL goals; sub-goals are nested artefacts visible only inside the parent detail screen.
Output: Two edits.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@hooks/useGoals.ts
@app/(tabs)/goals/index.tsx

<interfaces>
**useGoals** currently does `supabase.from('goals').select(...).eq('user_id', viewerUserId)` (the owned-goals query) PLUS a second query for joined shared goals (via `goal_contributors`). Both queries must additionally filter `.is('parent_goal_id', null)` so a sub-goal that happens to be inherited under the same user_id never shows up on the top-level list.

**Sub-goal counts:** the simplest correct approach is to fetch counts per parent in a single follow-up query:
```typescript
const { data } = await supabase
    .from('goals')
    .select('parent_goal_id', { count: 'exact', head: false })
    .in('parent_goal_id', topLevelGoalIds);
```
Then group by `parent_goal_id` in JS to produce `Record<parentId, number>`. Expose alongside `goals` in the hook return.

Alternatively, add a computed column / view. But for v1 the follow-up query is fine — small N.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Filter sub-goals out of useGoals (BOTH queries) + return subGoalCounts</name>
  <files>hooks/useGoals.ts</files>
  <action>
Open `hooks/useGoals.ts`.

**Edit A:** Locate BOTH supabase SELECTs that load the viewer's owned goals AND joined shared goals (around fetchGoals). Append `.is('parent_goal_id', null)` to EACH `from('goals').select(...)` chain — there are exactly two such chains in this file (owned-goals query and joined-shared-goals query). Both MUST get the filter. The verify step asserts this by counting occurrences.

**Edit B:** After both result sets are merged into the final `goals` array, add a follow-up query to count sub-goals per parent:

```typescript
const ids = goals.map((g) => g.id);
let subGoalCounts: Record<string, number> = {};
if (ids.length > 0) {
    const { data: subRows } = await supabase
        .from('goals')
        .select('parent_goal_id')
        .in('parent_goal_id', ids);
    (subRows ?? []).forEach((r: { parent_goal_id: string | null }) => {
        if (r.parent_goal_id) {
            subGoalCounts[r.parent_goal_id] = (subGoalCounts[r.parent_goal_id] ?? 0) + 1;
        }
    });
}
```

Store in state via a new `setSubGoalCounts` setter and include `subGoalCounts` in the hook return object. The return shape becomes `{ goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal, subGoalCounts }`.

Also extend the existing realtime subscription on the `goals` table — the filter `user_id=eq.${viewerUserId}` already triggers on sub-goal inserts (sub-goals inherit parent's user_id per 02-06), so no extra subscription is needed.
  </action>
  <verify>
    <automated>[ "$(grep -c "is('parent_goal_id', null)" hooks/useGoals.ts)" -ge 2 ] &amp;&amp; grep -q "subGoalCounts" hooks/useGoals.ts</automated>
  </verify>
  <done>useGoals returns top-level goals only (both owned + joined-shared queries patched) and exposes subGoalCounts map.</done>
</task>

<task type="auto">
  <name>Task 2: Render sub-goal badge on each goal row in goals list</name>
  <files>app/(tabs)/goals/index.tsx</files>
  <action>
Open `app/(tabs)/goals/index.tsx`. Destructure `subGoalCounts` from `useGoals()`:

```typescript
const { goals, loading, refreshing, currencySymbol, refetch, subGoalCounts } = useGoals();
```

In the goal-row render (find the existing JSX that renders goal name + progress per row), conditionally render a badge below or next to the name when `(subGoalCounts[goal.id] ?? 0) > 0`:

```typescript
{subGoalCounts[goal.id] ? (
    <View style={styles.subGoalBadge}>
        <Text style={styles.subGoalBadgeText}>
            {subGoalCounts[goal.id]} sub-goal{subGoalCounts[goal.id] === 1 ? '' : 's'}
        </Text>
    </View>
) : null}
```

Add styles to the existing StyleSheet:
```typescript
subGoalBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    marginTop: 4,
},
subGoalBadgeText: { color: '#10B981', fontSize: 11, fontWeight: '600' },
```

Do not change navigation, refresh, or any other list logic.
  </action>
  <verify>
    <automated>grep -q "subGoalCounts" app/\(tabs\)/goals/index.tsx &amp;&amp; grep -q "subGoalBadge" app/\(tabs\)/goals/index.tsx</automated>
  </verify>
  <done>Goals list renders sub-goal badge per parent when count > 0.</done>
</task>

</tasks>

<verification>
- Sub-goals filtered out of top-level list via TWO `.is('parent_goal_id', null)` calls (verify asserts ≥2).
- Badge renders only when count > 0.
</verification>

<success_criteria>
- `grep -c "parent_goal_id\|subGoalCount" hooks/useGoals.ts app/(tabs)/goals/index.tsx` returns >= 3.
- `grep -c "is('parent_goal_id', null)" hooks/useGoals.ts` returns ≥ 2.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-14-SUMMARY.md`.
</output>
