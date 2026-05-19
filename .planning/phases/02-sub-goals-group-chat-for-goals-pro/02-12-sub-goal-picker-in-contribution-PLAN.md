---
phase: 02
plan: 12
type: execute
wave: 5
depends_on: ["02-07", "02-11"]
files_modified:
  - app/(tabs)/goals/[id].tsx
  - supabase/migrations/20260516000005_contribution_sub_goal_followup.sql
  - components/SubGoalPicker.tsx
autonomous: true
requirements: [D-18, D-14]
tags: [ui, contribution-flow, sub-goals, earmark]
must_haves:
  truths:
    - "The contribution sheet on the parent goal screen renders a SubGoalPicker when subGoals.length > 0"
    - "Picker default = 'All goal (unallocated)' i.e. sub_goal_id = null"
    - "When user picks a sub-goal AND the contribution write succeeds, the new contribution row has sub_goal_id set via a follow-up UPDATE (NOT a redefined RPC)"
    - "Non-Pro members of a shared goal see and can use the picker for existing sub-goals (D-14)"
    - "A BEFORE UPDATE trigger on goal_contributions guards sub_goal_id mutations: only the contribution's user_id, only within 60 seconds of created_at, only when previous value was NULL"
  artifacts:
    - path: "components/SubGoalPicker.tsx"
      provides: "Horizontal chip selector for sub-goals"
      contains: "export function SubGoalPicker"
    - path: "app/(tabs)/goals/[id].tsx"
      provides: "Wire selectedSubGoalId state into both personal-goal and shared-goal contribution paths, including the follow-up UPDATE for shared goals"
      contains: "selectedSubGoalId"
    - path: "supabase/migrations/20260516000005_contribution_sub_goal_followup.sql"
      provides: "BEFORE UPDATE trigger on goal_contributions to safely allow the client-side sub_goal_id follow-up write"
      contains: "trg_goal_contributions_sub_goal_followup"
  key_links:
    - from: "SubGoalPicker selection"
      to: "goal_contributions.sub_goal_id column"
      via: "Personal: insert payload includes sub_goal_id. Shared: existing RPC call THEN a follow-up supabase.from('goal_contributions').update({sub_goal_id}).eq('id', returnedId) — guarded by the trigger added in this plan"
      pattern: "sub_goal_id"
---

<objective>
Add a sub-goal earmark picker into the existing contribution flow on `app/(tabs)/goals/[id].tsx`. The picker shows when at least one sub-goal exists; default is "unallocated" (null). The selected `sub_goal_id` is included on the contribution write so the earmark is recorded.

Crucially: any member (including non-Pro) of a shared goal can earmark to an existing sub-goal (D-14, D-18) — the picker is NOT Pro-gated, only the creation of new sub-goals is.

**Architectural note (revision):** We DO NOT redefine the `add_shared_goal_contribution` RPC. The latest definition of that function is spread across multiple migrations and is non-trivial to safely reproduce. Instead, for shared goals we keep the existing single-round-trip RPC call unchanged, and issue a tiny FOLLOW-UP `UPDATE` from the client to set `sub_goal_id` on the row returned by the RPC. To make that two-step write safe we add a BEFORE UPDATE trigger on `goal_contributions` that allows `sub_goal_id` to be set only by the contribution's own `user_id`, only within 60 seconds of `created_at`, and only when the previous value was NULL.

Purpose: Sub-goals are only useful if you can actually contribute to them.
Output: One small migration + one new component + edits to the contribution-write site(s).
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@app/(tabs)/goals/[id].tsx
@hooks/useSubGoals.ts
@supabase/migrations/20260409000000_shared_goals.sql

<interfaces>
**Contribution write sites in `app/(tabs)/goals/[id].tsx`:**
- For SHARED goals (`SharedGoalDetailScreen`, starts line 172): currently calls the RPC `add_shared_goal_contribution(...)` which returns the inserted contribution row (or at least its id). Keep that call unchanged. AFTER it succeeds AND `selectedSubGoalId` is non-null, issue a follow-up:
  ```typescript
  await supabase.from('goal_contributions').update({ sub_goal_id: selectedSubGoalId }).eq('id', returnedContributionId);
  ```
  The trigger added by this plan ensures only the contributor can set this and only within 60s of `created_at`.
- For PERSONAL goals (`PersonalGoalDetailScreen`, starts line 1037): the file does its own insert into `goal_contributions` via supabase-js. Add `sub_goal_id: selectedSubGoalId` to that insert payload directly (no trigger interaction needed because it's an INSERT, not an UPDATE).

**Earmark column from 02-02:** `goal_contributions.sub_goal_id` is nullable.

**Picker UI:** horizontal scrolling pill row (similar to category chips used elsewhere). Items: `[All goal (unallocated), <each sub-goal name>]`. Selected pill highlighted with `#10B981` background.

**Why a trigger, not RLS:** RLS UPDATE policies can permit the column write, but they cannot easily encode the time-window OR the "previous value was NULL" guard without becoming ugly. A BEFORE UPDATE trigger raises a clean exception that surfaces as `error.message` on the client; the policy stays simple.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add BEFORE UPDATE trigger guarding sub_goal_id mutations on goal_contributions</name>
  <files>supabase/migrations/20260516000005_contribution_sub_goal_followup.sql</files>
  <action>
Create `supabase/migrations/20260516000005_contribution_sub_goal_followup.sql` with EXACTLY this content. Do NOT redefine `add_shared_goal_contribution` (this is a deliberate architectural choice — see plan objective).

```sql
-- ============================================================================
-- Migration: Safe client-side sub_goal_id follow-up on goal_contributions
-- (Phase 02 D-18 — revision)
-- ============================================================================
--
-- Background: the existing add_shared_goal_contribution RPC is non-trivial and
-- spans multiple prior migrations. Rather than redefine it, we keep it as-is
-- and let the client do a tiny follow-up UPDATE to set sub_goal_id on the row
-- it just inserted via the RPC. This trigger keeps that pattern safe.
--
-- Constraints enforced:
--   1. Only the row's own user_id may set sub_goal_id via UPDATE.
--   2. Only within 60 seconds of created_at (i.e. immediately after the
--      contribution write — not a back-dated re-earmark months later).
--   3. Only when the previous value was NULL (you can earmark an
--      unallocated contribution, but you cannot reroute an already-earmarked
--      contribution from sub-goal A to sub-goal B via this path).
--   4. Defence-in-depth: the new sub-goal MUST belong to the same parent
--      goal as the contribution.
--
-- Any OTHER column change in the same UPDATE statement is unaffected (the
-- trigger only fires logic when sub_goal_id is being changed).
--
-- Safe to re-run.
-- ============================================================================

CREATE OR REPLACE FUNCTION trg_goal_contributions_sub_goal_followup()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_parent UUID;
BEGIN
    -- Fast path: nothing to do unless sub_goal_id is being changed.
    IF NEW.sub_goal_id IS NOT DISTINCT FROM OLD.sub_goal_id THEN
        RETURN NEW;
    END IF;

    -- Caller must be the row's contributor.
    IF auth.uid() IS NULL OR auth.uid() <> OLD.user_id THEN
        RAISE EXCEPTION 'forbidden: sub_goal_id may only be set by the contribution''s own user'
            USING ERRCODE = 'P0001';
    END IF;

    -- Only allow setting NULL -> non-NULL (cannot reroute already-earmarked rows).
    IF OLD.sub_goal_id IS NOT NULL THEN
        RAISE EXCEPTION 'forbidden: sub_goal_id is immutable once set'
            USING ERRCODE = 'P0001';
    END IF;

    -- Time window: must happen within 60 seconds of the original insert.
    IF NEW.created_at IS NULL OR NOW() - OLD.created_at > INTERVAL '60 seconds' THEN
        RAISE EXCEPTION 'forbidden: sub_goal_id follow-up window has expired (60s after created_at)'
            USING ERRCODE = 'P0001';
    END IF;

    -- Defence-in-depth: the new sub-goal must belong to the same parent goal as
    -- the contribution. Without this, a malicious client could earmark a
    -- contribution against an arbitrary sub-goal of a different goal entirely.
    IF NEW.sub_goal_id IS NOT NULL THEN
        SELECT parent_goal_id INTO v_parent FROM goals WHERE id = NEW.sub_goal_id;
        IF v_parent IS NULL OR v_parent <> NEW.goal_id THEN
            RAISE EXCEPTION 'validation_failed: sub_goal_id does not belong to this contribution''s goal'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_goal_contributions_sub_goal_followup ON goal_contributions;
CREATE TRIGGER trg_goal_contributions_sub_goal_followup
    BEFORE UPDATE ON goal_contributions
    FOR EACH ROW
    EXECUTE FUNCTION trg_goal_contributions_sub_goal_followup();

COMMENT ON FUNCTION trg_goal_contributions_sub_goal_followup IS
    'Guards client-side follow-up writes that set goal_contributions.sub_goal_id '
    'immediately after add_shared_goal_contribution returns. Phase 02 D-18 '
    '(revision: avoids redefining the RPC).';

-- ----------------------------------------------------------------------------
-- RLS: ensure the UPDATE path is permitted for the row's own user_id. Many
-- projects already have a permissive own-row UPDATE policy on goal_contributions;
-- this DO block adds one only if no such policy exists, so it is safe to re-run
-- regardless of whether the project's earlier migrations already covered it.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'goal_contributions'
          AND cmd = 'UPDATE'
          AND policyname = 'goal_contributions_own_update'
    ) THEN
        EXECUTE $POL$
            CREATE POLICY "goal_contributions_own_update"
                ON goal_contributions
                FOR UPDATE
                TO authenticated
                USING (user_id = auth.uid())
                WITH CHECK (user_id = auth.uid());
        $POL$;
    END IF;
END$$;
```
  </action>
  <verify>
    <automated>test -f supabase/migrations/20260516000005_contribution_sub_goal_followup.sql &amp;&amp; grep -q "trg_goal_contributions_sub_goal_followup" supabase/migrations/20260516000005_contribution_sub_goal_followup.sql &amp;&amp; grep -q "60 seconds" supabase/migrations/20260516000005_contribution_sub_goal_followup.sql &amp;&amp; grep -q "sub_goal_id is immutable once set" supabase/migrations/20260516000005_contribution_sub_goal_followup.sql &amp;&amp; ! grep -q "CREATE OR REPLACE FUNCTION add_shared_goal_contribution" supabase/migrations/20260516000005_contribution_sub_goal_followup.sql</automated>
  </verify>
  <done>Migration adds a BEFORE UPDATE trigger that allows sub_goal_id NULL→non-NULL only by the contributor, within 60s of created_at, and only when the sub-goal belongs to the same parent. Does NOT redefine add_shared_goal_contribution.</done>
</task>

<task type="auto">
  <name>Task 2: Create SubGoalPicker component</name>
  <files>components/SubGoalPicker.tsx</files>
  <action>
Create `components/SubGoalPicker.tsx`:

```typescript
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import type { SubGoal } from '../hooks/useSubGoals';

interface SubGoalPickerProps {
    subGoals: SubGoal[];
    value: string | null;            // sub_goal_id or null = unallocated
    onChange: (subGoalId: string | null) => void;
}

export function SubGoalPicker({ subGoals, value, onChange }: SubGoalPickerProps) {
    if (subGoals.length === 0) return null;
    return (
        <View style={styles.wrap}>
            <Text style={styles.label}>Earmark to</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
                <Chip label="All goal" selected={value === null} onPress={() => onChange(null)} />
                {subGoals.map((sg) => (
                    <Chip
                        key={sg.sub_goal_id}
                        label={sg.name}
                        selected={value === sg.sub_goal_id}
                        onPress={() => onChange(sg.sub_goal_id)}
                    />
                ))}
            </ScrollView>
        </View>
    );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
    return (
        <TouchableOpacity
            accessibilityRole="button"
            onPress={onPress}
            style={[styles.chip, selected && styles.chipSelected]}
        >
            <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
                {label}
            </Text>
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    wrap: { marginTop: 12 },
    label: { color: '#9CA3AF', fontSize: 12, marginBottom: 6, paddingHorizontal: 4 },
    row: { gap: 8, paddingHorizontal: 4 },
    chip: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
    },
    chipSelected: { backgroundColor: '#10B981', borderColor: '#10B981' },
    chipText: { color: '#D1D5DB', fontSize: 13, fontWeight: '500' },
    chipTextSelected: { color: '#fff', fontWeight: '700' },
});
```
  </action>
  <verify>
    <automated>test -f components/SubGoalPicker.tsx &amp;&amp; grep -q "export function SubGoalPicker" components/SubGoalPicker.tsx</automated>
  </verify>
  <done>Picker renders chip row, default 'All goal', selecting calls onChange with sub_goal_id or null.</done>
</task>

<task type="auto">
  <name>Task 3: Wire SubGoalPicker into contribution flow + follow-up UPDATE on goal detail screen</name>
  <files>app/(tabs)/goals/[id].tsx</files>
  <action>
Edit `app/(tabs)/goals/[id].tsx`:

**Imports** (top of file, alongside the other relative imports):
```typescript
import { SubGoalPicker } from '../../../components/SubGoalPicker';
import { useSubGoals } from '../../../hooks/useSubGoals';
```

**Inside `SharedGoalDetailScreen` (starts line 172):**

1. Add state (near the other `useState` calls at the top of the component):
   ```typescript
   const { subGoals } = useSubGoals(goal?.id ?? null);
   const [selectedSubGoalId, setSelectedSubGoalId] = useState<string | null>(null);
   ```
2. In the contribution bottom sheet's render, place the picker immediately above the Save button:
   ```typescript
   <SubGoalPicker
       subGoals={subGoals}
       value={selectedSubGoalId}
       onChange={setSelectedSubGoalId}
   />
   ```
3. Reset `selectedSubGoalId` to `null` every time the contribution sheet opens (so re-opening doesn't carry stale state). Find the existing handler that opens the contribution sheet and add `setSelectedSubGoalId(null);` to it.
4. In the existing `supabase.rpc('add_shared_goal_contribution', { ... })` call site, do NOT add any new RPC parameter. Instead, capture the returned contribution id (the RPC already returns it; if it currently returns a row, read `data.id`; if it returns just an id, use `data`). Then, ONLY if `selectedSubGoalId` is non-null AND the RPC call succeeded, add this follow-up:
   ```typescript
   if (selectedSubGoalId) {
       const newContributionId = /* the id returned from add_shared_goal_contribution */;
       const { error: followupErr } = await supabase
           .from('goal_contributions')
           .update({ sub_goal_id: selectedSubGoalId })
           .eq('id', newContributionId);
       if (followupErr) {
           // Non-fatal: the contribution itself succeeded. Log + show a soft warning.
           console.warn('Earmark follow-up failed:', followupErr.message);
       }
   }
   ```
   If the existing RPC return shape is not obvious from the immediate context, read the `add_shared_goal_contribution` function definition once via:
   ```bash
   grep -rn "CREATE OR REPLACE FUNCTION add_shared_goal_contribution" supabase/migrations/ | tail -1
   ```
   and inspect that file's RETURNS clause. Adapt the destructuring accordingly. Do NOT modify the RPC.

**Inside `PersonalGoalDetailScreen` (starts line 1037):**

1. Add the same state (the hook will simply return an empty `subGoals` array if the personal goal has no sub-goals):
   ```typescript
   const { subGoals } = useSubGoals(goalRow?.id ?? null);
   const [selectedSubGoalId, setSelectedSubGoalId] = useState<string | null>(null);
   ```
2. Place the picker in the personal-goal contribution bottom sheet, above the Save button:
   ```typescript
   <SubGoalPicker
       subGoals={subGoals}
       value={selectedSubGoalId}
       onChange={setSelectedSubGoalId}
   />
   ```
3. In the existing `supabase.from('goal_contributions').insert({ ... })` call inside this renderer, ADD `sub_goal_id: selectedSubGoalId` to the payload object directly. (Insert path — no trigger needed; the trigger only guards UPDATEs.)
4. Reset state when the add-savings sheet opens.

**After both wirings:** ensure the existing `emitGoalsChanged({ reason: 'contribution_changed', goalId })` call still fires on success in both paths. `useSubGoals` is already subscribed to `goal_contributions` changes and will refresh sub-goal totals automatically.

Do NOT touch share-invite, payout, withdraw, or any other contribution metadata.
  </action>
  <verify>
    <automated>grep -q "SubGoalPicker" app/\(tabs\)/goals/\[id\].tsx &amp;&amp; grep -q "selectedSubGoalId" app/\(tabs\)/goals/\[id\].tsx &amp;&amp; grep -q "sub_goal_id" app/\(tabs\)/goals/\[id\].tsx &amp;&amp; [ "$(grep -c "useSubGoals(" "app/(tabs)/goals/[id].tsx")" -ge 2 ] &amp;&amp; grep -q "\.update({ sub_goal_id:" app/\(tabs\)/goals/\[id\].tsx</automated>
  </verify>
  <done>Picker rendered when sub-goals exist; SHARED path uses follow-up UPDATE (NOT a new RPC parameter); PERSONAL path threads sub_goal_id into the direct insert; state resets on sheet open in both renderers.</done>
</task>

</tasks>

<verification>
- New migration adds the BEFORE UPDATE trigger (no RPC redefinition).
- New SubGoalPicker component exists.
- Personal contribution insert includes sub_goal_id in the payload.
- Shared contribution call site issues a follow-up `.update({ sub_goal_id })` after the RPC returns.
</verification>

<success_criteria>
- `grep -c "sub_goal" app/(tabs)/goals/[id].tsx` returns >= 4.
- No migration file in this plan defines or redefines `add_shared_goal_contribution`.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-12-SUMMARY.md`.
</output>
