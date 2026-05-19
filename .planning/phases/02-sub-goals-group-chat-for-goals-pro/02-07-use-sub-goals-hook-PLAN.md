---
phase: 02
plan: 07
type: execute
wave: 3
depends_on: ["02-01", "02-02", "02-06"]
files_modified:
  - hooks/useSubGoals.ts
  - lib/goals.ts
autonomous: true
requirements: [D-06, D-17, D-18]
tags: [hooks, supabase, realtime, sub-goals]
must_haves:
  truths:
    - "useSubGoals(parentGoalId) returns { subGoals, loading, refetch, create, update, remove }"
    - "Realtime subscription on goals filtered by parent_goal_id refetches when sub-goals change"
    - "create/update/remove invoke the matching RPC and call refetch on success"
  artifacts:
    - path: "hooks/useSubGoals.ts"
      provides: "SubGoal client API + realtime"
      contains: "export function useSubGoals"
    - path: "lib/goals.ts"
      provides: "sub_goal_changed added to the GoalsChangedReason union"
      contains: "sub_goal_changed"
  key_links:
    - from: "useSubGoals"
      to: "get_sub_goal_progress RPC + create_sub_goal/update_sub_goal/delete_sub_goal"
      via: "supabase.rpc() with the parent goal id"
      pattern: "supabase.rpc\\('get_sub_goal_progress'"
    - from: "useSubGoals realtime"
      to: "Supabase channel"
      via: "postgres_changes on goals filter=parent_goal_id=eq.{parentId}"
      pattern: "parent_goal_id=eq"
---

<objective>
Create the React Native client hook `useSubGoals(parentGoalId)` that wraps the three sub-goal RPCs from 02-06 and the progress RPC from 02-02, with a realtime backstop that refetches on any sub-goal row change.

Purpose: Single chokepoint for sub-goal data + mutations from UI. Mirrors the pattern of `useGoals.ts` and `useGoalWithdrawals.ts`.
Output: New hook file + a targeted edit to `lib/goals.ts`.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@hooks/useGoals.ts
@lib/goals.ts
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-01-sub-goals-schema-PLAN.md
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-02-earmark-schema-PLAN.md
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-06-sub-goal-rpcs-PLAN.md

<interfaces>
**Existing pattern from `hooks/useGoals.ts`:**
- Imports `supabase` from `'../lib/supabase'`.
- Uses `useAuth()` for current user via `'../context/AuthContext'`.
- Subscribes via `supabase.channel(...).on('postgres_changes', { event, schema, table, filter }, callback).subscribe()` and tears down via `supabase.removeChannel(channel)` in the effect cleanup.

**Existing `lib/goals.ts` (verified by reading the file during planning):**
- 31 lines total.
- Exports `GOALS_CHANGED_EVENT` (string constant) and `emitGoalsChanged(payload: GoalsChangedPayload)`.
- Has a private type alias at lines 6–12:
  ```typescript
  type GoalsChangedReason =
      | 'created'
      | 'joined'
      | 'updated'
      | 'deleted'
      | 'contribution_changed'
      | 'membership_changed';
  ```
- The type is NOT currently exported. Task 1 of this plan both (a) adds `'sub_goal_changed'` to the union AND (b) exports the type so consumers (hooks, tests) can import it.

**RPC shapes (from 02-06 and 02-02):**
- `supabase.rpc('get_sub_goal_progress', { p_parent_goal_id: id })` → array of `{ sub_goal_id, name, target_amount, current_amount }`.
- `supabase.rpc('create_sub_goal', { p_parent_goal_id, p_name, p_target_amount })` → uuid (new sub-goal id) or error with message `'pro_required' | 'forbidden' | 'validation_failed: ...' | 'goal_not_found' | 'auth_required'`.
- `supabase.rpc('update_sub_goal', { p_sub_goal_id, p_name, p_target_amount })` → void.
- `supabase.rpc('delete_sub_goal', { p_sub_goal_id })` → void.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add 'sub_goal_changed' to GoalsChangedReason and export the type</name>
  <files>lib/goals.ts</files>
  <action>
Open `lib/goals.ts`. The file is 31 lines. Make EXACTLY this edit — no other changes:

Replace the existing private type alias at lines 6–12:
```typescript
type GoalsChangedReason =
    | 'created'
    | 'joined'
    | 'updated'
    | 'deleted'
    | 'contribution_changed'
    | 'membership_changed';
```

With this exported, extended version:
```typescript
export type GoalsChangedReason =
    | 'created'
    | 'joined'
    | 'updated'
    | 'deleted'
    | 'contribution_changed'
    | 'membership_changed'
    | 'sub_goal_changed';
```

Do not modify `GOALS_CHANGED_EVENT`, `INVITE_CODE_CHARS`, `GoalsChangedPayload`, `emitGoalsChanged`, or `generateInviteCodeFallback`.
  </action>
  <verify>
    <automated>grep -q "sub_goal_changed" lib/goals.ts &amp;&amp; grep -q "export type GoalsChangedReason" lib/goals.ts</automated>
  </verify>
  <done>The `GoalsChangedReason` union exported from `lib/goals.ts` includes `'sub_goal_changed'`.</done>
</task>

<task type="auto" tdd="true">
  <name>Task 2: Implement useSubGoals hook</name>
  <files>hooks/useSubGoals.ts, __tests__/useSubGoals.test.ts</files>
  <behavior>
    - Test: initial mount with valid parentGoalId calls supabase.rpc('get_sub_goal_progress', { p_parent_goal_id }) once, sets loading false, exposes returned rows as `subGoals`.
    - Test: `create('Activities', 200)` calls supabase.rpc('create_sub_goal', { p_parent_goal_id, p_name: 'Activities', p_target_amount: 200 }) and triggers a refetch on success.
    - Test: `remove(subId)` calls supabase.rpc('delete_sub_goal', { p_sub_goal_id: subId }) and triggers refetch.
    - Test: a `pro_required` error from `create` surfaces as a thrown Error with `message === 'pro_required'` (callers map it to paywall).
    - Test: passing `null`/`undefined` parentGoalId results in no RPC call and empty subGoals.
  </behavior>
  <action>
Create `hooks/useSubGoals.ts` with the following implementation (TypeScript, React Native):

```typescript
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { emitGoalsChanged } from '../lib/goals';

export interface SubGoal {
    sub_goal_id: string;
    name: string;
    target_amount: number | null;
    current_amount: number;
}

interface UseSubGoalsReturn {
    subGoals: SubGoal[];
    loading: boolean;
    error: string | null;
    refetch: () => Promise<void>;
    create: (name: string, targetAmount?: number | null) => Promise<string>;
    update: (subGoalId: string, patch: { name?: string; targetAmount?: number | null }) => Promise<void>;
    remove: (subGoalId: string) => Promise<void>;
}

export function useSubGoals(parentGoalId: string | null | undefined): UseSubGoalsReturn {
    const [subGoals, setSubGoals] = useState<SubGoal[]>([]);
    const [loading, setLoading] = useState<boolean>(Boolean(parentGoalId));
    const [error, setError] = useState<string | null>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const fetchAll = useCallback(async () => {
        if (!parentGoalId) {
            setSubGoals([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        const { data, error: rpcErr } = await supabase.rpc('get_sub_goal_progress', {
            p_parent_goal_id: parentGoalId,
        });
        if (!mountedRef.current) return;
        if (rpcErr) {
            setError(rpcErr.message ?? 'sub_goals_fetch_failed');
            setSubGoals([]);
        } else {
            setError(null);
            setSubGoals((data ?? []) as SubGoal[]);
        }
        setLoading(false);
    }, [parentGoalId]);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // Realtime backstop — any change to a sub-goal of this parent triggers a refetch.
    useEffect(() => {
        if (!parentGoalId) return;
        const channel = supabase
            .channel(`sub-goals-${parentGoalId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goals', filter: `parent_goal_id=eq.${parentGoalId}` },
                () => {
                    fetchAll();
                },
            )
            // Also refetch when a contribution earmarks/un-earmarks against any sub-goal of this parent
            // (covers the case where another member contributes from a different device).
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_contributions', filter: `goal_id=eq.${parentGoalId}` },
                () => {
                    fetchAll();
                },
            )
            .subscribe();
        return () => {
            supabase.removeChannel(channel);
        };
    }, [parentGoalId, fetchAll]);

    const create = useCallback(
        async (name: string, targetAmount?: number | null): Promise<string> => {
            if (!parentGoalId) throw new Error('parent_goal_id required');
            const { data, error: rpcErr } = await supabase.rpc('create_sub_goal', {
                p_parent_goal_id: parentGoalId,
                p_name: name,
                p_target_amount: targetAmount ?? null,
            });
            if (rpcErr) throw new Error(rpcErr.message);
            await fetchAll();
            emitGoalsChanged({ reason: 'sub_goal_changed', goalId: parentGoalId });
            return data as string;
        },
        [parentGoalId, fetchAll],
    );

    const update = useCallback(
        async (subGoalId: string, patch: { name?: string; targetAmount?: number | null }) => {
            const { error: rpcErr } = await supabase.rpc('update_sub_goal', {
                p_sub_goal_id: subGoalId,
                p_name: patch.name ?? null,
                p_target_amount: patch.targetAmount === undefined ? null : patch.targetAmount,
            });
            if (rpcErr) throw new Error(rpcErr.message);
            await fetchAll();
            if (parentGoalId) emitGoalsChanged({ reason: 'sub_goal_changed', goalId: parentGoalId });
        },
        [fetchAll, parentGoalId],
    );

    const remove = useCallback(
        async (subGoalId: string) => {
            const { error: rpcErr } = await supabase.rpc('delete_sub_goal', {
                p_sub_goal_id: subGoalId,
            });
            if (rpcErr) throw new Error(rpcErr.message);
            await fetchAll();
            if (parentGoalId) emitGoalsChanged({ reason: 'sub_goal_changed', goalId: parentGoalId });
        },
        [fetchAll, parentGoalId],
    );

    return {
        subGoals,
        loading,
        error,
        refetch: fetchAll,
        create,
        update,
        remove,
    };
}
```

Also create `__tests__/useSubGoals.test.ts` covering the five behaviours listed. Mock `../lib/supabase` with a `rpc` jest.fn(). Use `@testing-library/react-native`'s `renderHook`. Mock `../lib/goals` to spy on `emitGoalsChanged`.
  </action>
  <verify>
    <automated>test -f hooks/useSubGoals.ts &amp;&amp; grep -q "export function useSubGoals" hooks/useSubGoals.ts &amp;&amp; grep -q "parent_goal_id=eq" hooks/useSubGoals.ts &amp;&amp; npx jest __tests__/useSubGoals.test.ts --no-coverage 2>&amp;1 | grep -qE "PASS|passed"</automated>
  </verify>
  <done>useSubGoals hook compiles, exposes the documented API, subscribes to realtime, and all five jest tests pass.</done>
</task>

</tasks>

<verification>
- New hook + test file exist.
- Hook subscribes to TWO channels (goals filtered by parent_goal_id + goal_contributions filtered by parent goal_id).
- Mutations emit `sub_goal_changed` on the global goals event bus.
- `GoalsChangedReason` is exported from `lib/goals.ts` and contains `'sub_goal_changed'`.
</verification>

<success_criteria>
- `grep -c "supabase.rpc" hooks/useSubGoals.ts` returns 4.
- Tests pass under jest.
- `grep -q "export type GoalsChangedReason" lib/goals.ts` succeeds.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-07-SUMMARY.md`.
</output>
