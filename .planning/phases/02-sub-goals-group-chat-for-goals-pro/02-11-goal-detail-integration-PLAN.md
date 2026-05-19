---
phase: 02
plan: 11
type: execute
wave: 4
depends_on: ["02-07", "02-09", "02-10"]
files_modified:
  - app/(tabs)/goals/[id].tsx
  - components/SubGoalList.tsx
autonomous: true
requirements: [D-15, D-16]
tags: [ui, goal-detail, sub-goals, chat-entry]
must_haves:
  truths:
    - "Shared goal detail header (SharedGoalDetailScreen, starting line 172) shows a MessageSquare chat icon to the right of the existing share button; tapping navigates to /goal-chat/{id}"
    - "Personal goal detail header (PersonalGoalDetailScreen, starting line 1037) does NOT show the chat icon (goal.is_shared === false for personal goals)"
    - "Below the parent progress bar in BOTH renderers, a SubGoalList renders one row per sub-goal with name, current/target amount, mini progress bar"
    - "Pro users see a '+ Add sub-goal' button at the bottom of the list that opens SubGoalBottomSheet"
    - "Non-Pro users do NOT see the add button"
  artifacts:
    - path: "app/(tabs)/goals/[id].tsx"
      provides: "Chat icon in shared header, sub-goal list integration in both renderers (lines ~573 and ~1223)"
      contains: "MessageSquare"
    - path: "components/SubGoalList.tsx"
      provides: "Inline sub-goal list with progress bars"
      contains: "export function SubGoalList"
  key_links:
    - from: "Chat icon Pressable"
      to: "/goal-chat/{id}"
      via: "router.push"
      pattern: "router.push\\(.*goal-chat"
    - from: "+ Add sub-goal button"
      to: "SubGoalBottomSheet"
      via: "ref.open()"
      pattern: "subGoalSheetRef.current\\?\\.open"
---

<objective>
Wire sub-goals + chat-entry into the existing goal detail screen `app/(tabs)/goals/[id].tsx`:

1. **Chat icon** in the shared-goal header (D-15). Solo goals never reach `SharedGoalDetailScreen` (the dispatcher at line 127 routes personal goals to `PersonalGoalDetailScreen` instead), so the icon does not need a runtime `is_shared` check inside `SharedGoalDetailScreen` — its mere placement in that renderer is sufficient. Tap navigates to `/goal-chat/{id}`.
2. **Sub-goal list** below the parent progress bar in BOTH `SharedGoalDetailScreen` (insert AFTER the closing `</View>` of `styles.progressCard` near line ~672) and `PersonalGoalDetailScreen` (insert AFTER the closing `</View>` of `styles.progressCard` near line ~1280, before the `personalStyles.actionRow` block).

Purpose: Surface both new capabilities at the natural entry point — the goal detail screen.
Output: Edit one screen + add one new component.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@app/(tabs)/goals/[id].tsx
@hooks/useSubGoals.ts
@components/SubGoalBottomSheet.tsx

<interfaces>
**File layout (verified by reading the file during planning):**
- `GoalDetailDispatcher` — line 127, routes by personal vs shared.
- `SharedGoalDetailScreen` — starts line 172.
  - Header markup: lines 573–584 (back button, headerCenter, share button).
  - Progress card: lines 600–~672, with closing `</View>` of the progressCard around the area that ends before the next sibling section.
- `PersonalGoalDetailScreen` — starts line 1037.
  - Header markup: lines 1223–1234 (back button, headerCenter, placeholder share-slot at line 1233).
  - Progress card: lines 1248–1280, followed by `personalStyles.actionRow` at line 1283.

**Header pattern in `SharedGoalDetailScreen` (lines 573–584):**
```typescript
<View style={styles.header}>
    <Pressable style={styles.backBtn} onPress={() => router.back()}>
        <ChevronLeft color="#FFFFFF" size={28} />
    </Pressable>
    <View style={styles.headerCenter}>
        <Text style={styles.headerEmoji}>{goal.emoji}</Text>
        <Text style={styles.headerTitle} numberOfLines={1}>{goal.name}</Text>
    </View>
    <Pressable style={styles.shareBtn} onPress={handleShareInvite}>
        <Share2 color="#10B981" size={22} />
    </Pressable>
</View>
```

**Header pattern in `PersonalGoalDetailScreen` (lines 1223–1234)** — note the right-side placeholder View (line 1233) that mirrors the share-button footprint. We do NOT add a chat icon here.

**Pro check:** existing imports include `getSubscriptionStatus` from `'../../../lib/subscription'`. Add the new `canCreateSubGoal` helper there. The SubGoalList component (created in Task 1) reads it internally — the goal-detail screen does not need to read it directly.

**Lucide icon:** `MessageSquare` already exported from `lucide-react-native` (verified via package usage on line 5 area: `ChevronLeft, Share2, Crown` etc.).

**Goal-chat route:** the file `app/goal-chat/[id].tsx` is being created in plan 02-13. Use `router.push({ pathname: '/goal-chat/[id]', params: { id: goal.id } })` per expo-router conventions.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Create SubGoalList component</name>
  <files>components/SubGoalList.tsx</files>
  <action>
Create `components/SubGoalList.tsx` with this content:

```typescript
import { Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSubGoals } from '../hooks/useSubGoals';
import { canCreateSubGoal } from '../lib/subscription';
import { SubGoalBottomSheet, SubGoalBottomSheetRef } from './SubGoalBottomSheet';

interface SubGoalListProps {
    parentGoalId: string;
    currencySymbol?: string;
}

export function SubGoalList({ parentGoalId, currencySymbol = '£' }: SubGoalListProps) {
    const { subGoals, loading } = useSubGoals(parentGoalId);
    const [canCreate, setCanCreate] = useState(false);
    const sheetRef = useRef<SubGoalBottomSheetRef>(null);

    useEffect(() => {
        let alive = true;
        canCreateSubGoal().then((ok) => {
            if (alive) setCanCreate(ok);
        });
        return () => {
            alive = false;
        };
    }, []);

    if (loading && subGoals.length === 0) {
        return (
            <View style={styles.empty}>
                <ActivityIndicator color="#9CA3AF" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <Text style={styles.heading}>Sub-goals</Text>

            {subGoals.length === 0 ? (
                <Text style={styles.helper}>No sub-goals yet.</Text>
            ) : (
                subGoals.map((sg) => {
                    const target = sg.target_amount;
                    const pct =
                        target && target > 0
                            ? Math.max(0, Math.min(1, sg.current_amount / target))
                            : null;
                    return (
                        <View key={sg.sub_goal_id} style={styles.row}>
                            <View style={styles.rowHead}>
                                <Text style={styles.rowName} numberOfLines={1}>{sg.name}</Text>
                                <Text style={styles.rowAmt}>
                                    {currencySymbol}{Number(sg.current_amount).toLocaleString('en-GB', { maximumFractionDigits: 2 })}
                                    {target != null ? ` / ${currencySymbol}${Number(target).toLocaleString('en-GB', { maximumFractionDigits: 2 })}` : ''}
                                </Text>
                            </View>
                            {pct != null ? (
                                <View style={styles.barTrack}>
                                    <View style={[styles.barFill, { width: `${pct * 100}%` }]} />
                                </View>
                            ) : null}
                        </View>
                    );
                })
            )}

            {canCreate ? (
                <Pressable
                    accessibilityRole="button"
                    onPress={() => sheetRef.current?.open()}
                    style={styles.addBtn}
                >
                    <Plus size={16} color="#10B981" />
                    <Text style={styles.addBtnText}>Add sub-goal</Text>
                </Pressable>
            ) : null}

            <SubGoalBottomSheet ref={sheetRef} parentGoalId={parentGoalId} currencySymbol={currencySymbol} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginTop: 16, paddingHorizontal: 16 },
    heading: { color: '#F9FAFB', fontSize: 15, fontWeight: '600', marginBottom: 8 },
    helper: { color: '#9CA3AF', fontSize: 13, marginBottom: 12 },
    empty: { paddingVertical: 16, alignItems: 'center' },
    row: { backgroundColor: '#1F2937', borderRadius: 12, padding: 12, marginBottom: 8 },
    rowHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    rowName: { color: '#F9FAFB', fontSize: 14, fontWeight: '500', flex: 1, marginRight: 8 },
    rowAmt: { color: '#D1D5DB', fontSize: 13 },
    barTrack: { height: 6, backgroundColor: '#111827', borderRadius: 3, overflow: 'hidden' },
    barFill: { height: 6, backgroundColor: '#10B981' },
    addBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B981',
        borderStyle: 'dashed',
        marginTop: 4,
    },
    addBtnText: { color: '#10B981', fontSize: 14, fontWeight: '600' },
});
```
  </action>
  <verify>
    <automated>test -f components/SubGoalList.tsx &amp;&amp; grep -q "export function SubGoalList" components/SubGoalList.tsx &amp;&amp; grep -q "canCreateSubGoal" components/SubGoalList.tsx</automated>
  </verify>
  <done>SubGoalList renders sub-goals with name/progress; "+ Add sub-goal" button visible only when canCreateSubGoal() resolves true.</done>
</task>

<task type="auto">
  <name>Task 2: Wire chat icon (shared only) + SubGoalList into BOTH renderers</name>
  <files>app/(tabs)/goals/[id].tsx</files>
  <action>
Edit `app/(tabs)/goals/[id].tsx`. The file is 2138 lines and contains TWO renderer functions: `SharedGoalDetailScreen` (starts line 172) and `PersonalGoalDetailScreen` (starts line 1037). EVERY change below must be applied to the correct renderer with the exact line-range anchors stated. Read the file once before editing to confirm the anchors are still accurate.

**Step A — Extend the lucide import.** Find the existing `import { ... } from 'lucide-react-native';` near line 5 area and add `MessageSquare` to its destructured list. Resulting line (example):
```typescript
import { ArrowDownToLine, Check, ChevronLeft, Copy, Crown, MessageSquare, Share2, UserMinus, Users } from 'lucide-react-native';
```

**Step B — Add the SubGoalList import** near other relative imports (after the existing component imports around line 24):
```typescript
import { SubGoalList } from '../../../components/SubGoalList';
```

**Step C — `SharedGoalDetailScreen` header (chat icon).** Locate the header block at lines 573–584. Replace the SINGLE share-button Pressable (line 581-583) with a wrapping right-side `<View>` that holds both the chat icon AND the existing share button:

Before (lines 581-583):
```typescript
                    <Pressable style={styles.shareBtn} onPress={handleShareInvite}>
                        <Share2 color="#10B981" size={22} />
                    </Pressable>
```

After:
```typescript
                    <View style={styles.headerRightRow}>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Open goal chat"
                            style={styles.chatBtn}
                            onPress={() => router.push({ pathname: '/goal-chat/[id]', params: { id: goal.id } })}
                        >
                            <MessageSquare size={20} color="#F9FAFB" />
                        </Pressable>
                        <Pressable style={styles.shareBtn} onPress={handleShareInvite}>
                            <Share2 color="#10B981" size={22} />
                        </Pressable>
                    </View>
```

Do NOT add this chat icon to `PersonalGoalDetailScreen` (lines 1223-1234) — its header keeps the existing placeholder `<View style={styles.shareBtn} />` at line 1233 unchanged.

**Step D — Add styles.** Append to the SHARED StyleSheet (the main `styles` block — NOT `personalStyles`). Look around line 1579 for `headerCenter` to confirm you are in the right StyleSheet, then add:
```typescript
headerRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
chatBtn: { padding: 8, borderRadius: 8 },
```

**Step E — SubGoalList in `SharedGoalDetailScreen`.** The progress card block runs lines 600–672 (`<View style={styles.progressCard}>` through its closing `</View>`). Immediately AFTER the closing `</View>` that ends the progressCard block, insert:
```typescript
                    <SubGoalList parentGoalId={goal.id} currencySymbol={goalCurrency ?? '£'} />
```
(`goalCurrency` is already in scope at line 211 in this renderer.)

**Step F — SubGoalList in `PersonalGoalDetailScreen`.** The progress card block runs lines 1248–1280 (`<View style={styles.progressCard}>` through its closing `</View>` at ~1280). The next sibling is `<View style={personalStyles.actionRow}>` at line 1283. Insert the SubGoalList between them:

Before (around line 1280-1283):
```typescript
                    </View>

                    {/* Add Savings + Withdraw button row (spec 2.3) */}
                    <View style={personalStyles.actionRow}>
```

After:
```typescript
                    </View>

                    <SubGoalList parentGoalId={goalRow.id} currencySymbol={'£'} />

                    {/* Add Savings + Withdraw button row (spec 2.3) */}
                    <View style={personalStyles.actionRow}>
```
(Personal goals do not carry a `currency_code` field in this renderer's `goalRow` shape per line 1083's select; defaulting to `'£'` matches the existing personal-goal fmt at line 1186.)

**Step G — Final assertions:** after editing, the file must contain EXACTLY 2 occurrences of `<SubGoalList` and EXACTLY 1 occurrence of `<MessageSquare`. Do NOT add the chat icon to the personal renderer. Do NOT touch contribution flow, share invite, payouts, withdraw modal, or any other logic.
  </action>
  <verify>
    <automated>grep -q "MessageSquare" "app/(tabs)/goals/[id].tsx" &amp;&amp; grep -q "import { SubGoalList }" "app/(tabs)/goals/[id].tsx" &amp;&amp; grep -q "goal-chat" "app/(tabs)/goals/[id].tsx" &amp;&amp; [ "$(grep -c "<SubGoalList" "app/(tabs)/goals/[id].tsx")" -eq 2 ] &amp;&amp; [ "$(grep -c "<MessageSquare" "app/(tabs)/goals/[id].tsx")" -eq 1 ] &amp;&amp; grep -q "headerRightRow" "app/(tabs)/goals/[id].tsx"</automated>
  </verify>
  <done>Chat icon visible only in SharedGoalDetailScreen (1 MessageSquare occurrence); SubGoalList rendered in BOTH renderers (exactly 2 occurrences); headerRightRow + chatBtn styles added to the main StyleSheet. No other logic touched.</done>
</task>

</tasks>

<verification>
- `MessageSquare` imported exactly once.
- `SubGoalList` rendered exactly twice (once per renderer).
- Chat Pressable placed in the SharedGoalDetailScreen header only.
- headerRightRow style added.
</verification>

<success_criteria>
- `grep -c "goal-chat\|SubGoalList" "app/(tabs)/goals/[id].tsx"` returns >= 3.
- `grep -c "<SubGoalList" "app/(tabs)/goals/[id].tsx"` returns exactly 2.
- `grep -c "<MessageSquare" "app/(tabs)/goals/[id].tsx"` returns exactly 1.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-11-SUMMARY.md`.
</output>
