---
phase: 02
plan: 10
type: execute
wave: 4
depends_on: ["02-07"]
files_modified:
  - components/SubGoalBottomSheet.tsx
autonomous: true
requirements: [D-17]
tags: [components, bottom-sheet, sub-goals, ui]
must_haves:
  truths:
    - "SubGoalBottomSheet renders a forwardRef bottom sheet with fields: Name (required), Target Amount (optional, decimal keyboard)"
    - "Submitting calls useSubGoals().create(name, targetAmount) and dismisses the sheet on success"
    - "Pro-required errors surface a paywall-style alert and keep the sheet open"
    - "Web-safe: no await Promise+Alert.alert callback pattern (cerebrum DNR 2026-05-13)"
  artifacts:
    - path: "components/SubGoalBottomSheet.tsx"
      provides: "SubGoalBottomSheet component (forwardRef<BottomSheet, Props>)"
      contains: "export const SubGoalBottomSheet"
  key_links:
    - from: "SubGoalBottomSheet.handleSubmit"
      to: "useSubGoals().create"
      via: "Pass parentGoalId from props"
      pattern: "create\\("
---

<objective>
Create `components/SubGoalBottomSheet.tsx` — a bottom sheet for creating a sub-goal under a given parent. Two fields only: Name (required, max 80 chars), Target Amount (optional, NUMERIC ≥ 0). No date, no shared toggle (sub-goals inherit shared-ness from the parent per D-03).

Purpose: Mirror `GoalBottomSheet.tsx` look-and-feel without its complexity (no emoji picker — sub-goals inherit parent's; no date; no share flow).
Output: One new component file.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@components/GoalBottomSheet.tsx
@hooks/useSubGoals.ts

<interfaces>
**Pattern from `GoalBottomSheet.tsx`:**
- `import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';`
- `export const GoalBottomSheet = forwardRef<BottomSheet, GoalBottomSheetProps>(function ... (props, ref) { ... });`
- `KeyboardDoneBar` from `./KeyboardDoneBar` is used for iOS keyboard "Done" affordance via `inputAccessoryViewID` (constant string like `'goalBottomSheetInputs'`).
- Validation uses `Alert.alert` with single OK button on errors. Per cerebrum DNR `[2026-05-13]`: never `await Promise + Alert.alert callbacks` — synchronous Alert.alert is fine; only the `await Promise(resolve => Alert.alert(...))` pattern is forbidden.

**Hook from 02-07:** `useSubGoals(parentGoalId)` exposes `create(name, targetAmount)` which throws `Error('pro_required'|'forbidden'|'validation_failed: ...')` on failure.

**Cerebrum BUG-244 reminder:** Do NOT wrap the bottom-sheet in a fresh `GestureHandlerRootView`. Root GHRV is mounted once in `app/_layout.tsx`.

**Cerebrum BiometricVault / sub-page note:** Just use `<BottomSheet>` and `<BottomSheetScrollView>` directly inside the rendering tree.
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Implement SubGoalBottomSheet component</name>
  <files>components/SubGoalBottomSheet.tsx</files>
  <action>
Create `components/SubGoalBottomSheet.tsx` with this content. Mirror styling from `GoalBottomSheet.tsx` (same accent colour `#10B981`, same surface `#1F2937`, same input styles where reasonable).

```typescript
import BottomSheet, { BottomSheetScrollView, BottomSheetTextInput } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { useSubGoals } from '../hooks/useSubGoals';
import { KeyboardDoneBar } from './KeyboardDoneBar';

const SUB_GOAL_INPUT_ACCESSORY_ID = 'subGoalBottomSheetInputs';

interface SubGoalBottomSheetProps {
    parentGoalId: string;
    currencySymbol?: string;
    onCreated?: (subGoalId: string) => void;
}

export interface SubGoalBottomSheetRef {
    open: () => void;
    close: () => void;
}

export const SubGoalBottomSheet = forwardRef<SubGoalBottomSheetRef, SubGoalBottomSheetProps>(
    function SubGoalBottomSheet({ parentGoalId, currencySymbol = '£', onCreated }, ref) {
        const sheetRef = useRef<BottomSheet>(null);
        const { create } = useSubGoals(parentGoalId);

        const [name, setName] = useState('');
        const [targetAmount, setTargetAmount] = useState('');
        const [loading, setLoading] = useState(false);

        useImperativeHandle(ref, () => ({
            open: () => {
                setName('');
                setTargetAmount('');
                sheetRef.current?.expand();
            },
            close: () => sheetRef.current?.close(),
        }));

        const handleSubmit = async () => {
            const trimmed = name.trim();
            if (!trimmed) {
                Alert.alert('Missing name', 'Please give this sub-goal a name.');
                return;
            }
            if (trimmed.length > 80) {
                Alert.alert('Name too long', 'Names must be 80 characters or fewer.');
                return;
            }

            let parsedTarget: number | null = null;
            if (targetAmount.trim() !== '') {
                const v = parseFloat(targetAmount);
                if (isNaN(v) || v < 0) {
                    Alert.alert('Invalid target', 'Target must be a number greater than or equal to 0.');
                    return;
                }
                parsedTarget = v;
            }

            setLoading(true);
            try {
                const newId = await create(trimmed, parsedTarget);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                Keyboard.dismiss();
                sheetRef.current?.close();
                onCreated?.(newId);
            } catch (err) {
                const msg = err instanceof Error ? err.message : 'sub_goal_create_failed';
                if (msg === 'pro_required') {
                    Alert.alert(
                        'Stash Pro feature',
                        'Sub-goals are part of Stash Pro. Upgrade to break goals into named buckets.',
                        [{ text: 'OK' }],
                    );
                } else if (msg === 'forbidden') {
                    Alert.alert("Can't add sub-goal", 'You need to be a member of this goal.');
                } else if (msg.startsWith('validation_failed')) {
                    Alert.alert('Check your entries', msg.replace(/^validation_failed:\s*/, ''));
                } else {
                    Alert.alert('Could not add sub-goal', msg);
                }
            } finally {
                setLoading(false);
            }
        };

        return (
            <BottomSheet
                ref={sheetRef}
                index={-1}
                snapPoints={['55%']}
                enablePanDownToClose
                backgroundStyle={styles.sheetBg}
                handleIndicatorStyle={styles.handleIndicator}
            >
                <BottomSheetScrollView contentContainerStyle={styles.content}>
                    <Text style={styles.title}>Add sub-goal</Text>
                    <Text style={styles.helper}>
                        Sub-goals are flexible buckets. Targets are optional and don't have to add up to the parent.
                    </Text>

                    <Text style={styles.label}>Name</Text>
                    <BottomSheetTextInput
                        value={name}
                        onChangeText={setName}
                        placeholder="e.g. Activities"
                        placeholderTextColor="#6B7280"
                        style={styles.input}
                        maxLength={80}
                        autoCapitalize="sentences"
                        inputAccessoryViewID={Platform.OS === 'ios' ? SUB_GOAL_INPUT_ACCESSORY_ID : undefined}
                    />

                    <Text style={styles.label}>Target ({currencySymbol}) — optional</Text>
                    <BottomSheetTextInput
                        value={targetAmount}
                        onChangeText={setTargetAmount}
                        placeholder="0.00"
                        placeholderTextColor="#6B7280"
                        keyboardType="decimal-pad"
                        style={styles.input}
                        inputAccessoryViewID={Platform.OS === 'ios' ? SUB_GOAL_INPUT_ACCESSORY_ID : undefined}
                    />

                    <Pressable
                        accessibilityRole="button"
                        onPress={handleSubmit}
                        disabled={loading}
                        style={[styles.submit, loading && { opacity: 0.6 }]}
                    >
                        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitText}>Add sub-goal</Text>}
                    </Pressable>
                </BottomSheetScrollView>

                {Platform.OS === 'ios' ? <KeyboardDoneBar nativeID={SUB_GOAL_INPUT_ACCESSORY_ID} /> : null}
            </BottomSheet>
        );
    },
);

const styles = StyleSheet.create({
    sheetBg: { backgroundColor: '#1F2937' },
    handleIndicator: { backgroundColor: '#4B5563' },
    content: { padding: 20, paddingBottom: 40 },
    title: { color: '#F9FAFB', fontSize: 20, fontWeight: '700', marginBottom: 4 },
    helper: { color: '#9CA3AF', fontSize: 13, marginBottom: 20 },
    label: { color: '#D1D5DB', fontSize: 13, marginTop: 12, marginBottom: 6 },
    input: {
        backgroundColor: '#111827',
        color: '#F9FAFB',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
    },
    submit: {
        marginTop: 24,
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
```
  </action>
  <verify>
    <automated>test -f components/SubGoalBottomSheet.tsx &amp;&amp; grep -q "export const SubGoalBottomSheet" components/SubGoalBottomSheet.tsx &amp;&amp; grep -q "useSubGoals" components/SubGoalBottomSheet.tsx &amp;&amp; grep -q "pro_required" components/SubGoalBottomSheet.tsx</automated>
  </verify>
  <done>Component file exists, forwardRef with `open()`/`close()`, uses useSubGoals().create, handles pro_required/forbidden/validation_failed errors with friendly alerts.</done>
</task>

</tasks>

<verification>
- Component exports `SubGoalBottomSheet` and ref interface.
- Uses `BottomSheet` from `@gorhom/bottom-sheet` (no fresh GHRV).
- Imports `useSubGoals` from `../hooks/useSubGoals`.
</verification>

<success_criteria>
- File exists; ref-style API (open/close) compiles.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-10-SUMMARY.md`.
</output>
