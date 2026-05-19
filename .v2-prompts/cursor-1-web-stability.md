# Cursor task 1 — Web stability: bottom-sheet shim + Pots/Goals delete + Pot withdraw confirmation

## Repo
`/Users/ammad/Downloads/Projects/STASH_AI-v2` — branch `v2-deploy`. Expo / React Native app running on iOS, Android, AND Web (Expo for Web). The team is mostly testing on Web during v2 prep.

## What's broken (user-reported)

### 1. `RNTextInput.default.State.currentlyFocusedInput is not a function`
Thrown by `@gorhom/bottom-sheet/lib/module/components/bottomSheetTextInput/BottomSheetTextInput.js` line 37 inside `handleOnBlur`. Happens on every `onBlur` of every `BottomSheetTextInput` on Web. Root cause: `react-native-web`'s `TextInput.State` does not implement `currentlyFocusedInput()` — only `currentlyFocusedField()`. The blur handler throws, which prevents the bottom sheet's downstream handlers from running. Symptom: tapping "Done" on the Add Debt sheet won't dismiss it until the sheet is closed and reopened.

### 2. Pot withdrawal skips the confirmation questions
`app/(tabs)/spending.tsx::handleAmountSubmit` (lines ~165–229) currently does biometric auth and then withdraws. The user wants explicit confirmation BEFORE the withdraw fires — something like "What is this withdrawal for?" with reason choices, plus a final "Are you sure?" if they're emptying the pot. Today there's no prompt at all.

### 3. Delete buttons in Pots and Goals don't work on Web
`Alert.alert` is a no-op on `react-native-web`'s Pressable button callbacks — buttons render but their `onPress` never fires. So `handleDeletePot` in `app/(tabs)/spending.tsx` (line 232) and `handleDeleteGoal` in `app/(tabs)/goals/index.tsx` (line 110) both render the dialog but the Delete button never executes the deletion. Web users can't delete pots or goals.

## Files you own (no overlap with sibling agents)
- `app/_layout.tsx` — to install the bottom-sheet web shim
- `app/(tabs)/spending.tsx` — delete handler + withdraw confirmation flow ONLY. Do NOT touch the `fetchPots` query (was just edited to add `.neq('goal_type','debt_payoff')` and another agent's PR depends on it).
- `app/(tabs)/goals/index.tsx` — delete handler only. Do NOT touch the goals/[id].tsx file (Cursor 2 is adding a withdraw flow there).
- New files allowed: `lib/webConfirm.ts`, `lib/withdrawalReasons.ts`, `components/WithdrawConfirmSheet.tsx` (or similar)

## Files you must NOT touch
- `hooks/useDashboardData.ts`, `components/DebtSummaryCard.tsx`, `components/DebtBottomSheet.tsx` — mid-edit by sibling debt-rework
- `app/(tabs)/index.tsx` — sibling agents are mid-edit
- `app/(tabs)/goals/[id].tsx` — Cursor 2
- `app/cashflow.tsx`, `supabase/functions/cashflow-summary/` — Codex
- Anything in `app/credit-card/` — Cursor 2

## Implementation

### Fix 1 — bottom-sheet web shim (BEFORE anything else, this unblocks #2 and #3 testing)

In `app/_layout.tsx`, **before any other imports run**, install a polyfill for web. The cleanest place is at the very top of the file, right after the React import:

```ts
import { Platform, TextInput as RNTextInput } from 'react-native';

if (Platform.OS === 'web') {
    const RNTextInputState = (RNTextInput as any).State;
    if (RNTextInputState && typeof RNTextInputState.currentlyFocusedInput !== 'function') {
        RNTextInputState.currentlyFocusedInput = () =>
            RNTextInputState.currentlyFocusedField?.() ?? null;
    }
}
```

Why this works: `@gorhom/bottom-sheet` calls `RNTextInput.State.currentlyFocusedInput()`. On native it exists. On `react-native-web` only `currentlyFocusedField()` exists (returns the focused node handle or null). The shim aliases one to the other so the bottom-sheet blur handler stops throwing.

Verify by:
- `npm run web` (or `npx expo start --web`)
- Open Add Debt sheet from the dashboard FAB ("+ Debt"). Type something, tap Done. Sheet should close cleanly with no console error.
- Open browser devtools console. Should NOT see `RNTextInput.default.State.currentlyFocusedInput is not a function`.

### Fix 2 — Web-compatible confirmation helper

Create `lib/webConfirm.ts`:

```ts
import { Alert, Platform } from 'react-native';

export interface ConfirmOption {
    text: string;
    style?: 'default' | 'cancel' | 'destructive';
    onPress?: () => void | Promise<void>;
}

/**
 * Cross-platform confirm. On native, mirrors Alert.alert (which works).
 * On web, Alert.alert button callbacks silently no-op on Pressable taps
 * (react-native-web quirk), so we fall back to window.confirm + a manual
 * branch on yes/no. For destructive flows, the destructive button is the
 * "OK" path.
 */
export function confirmAction(
    title: string,
    message: string,
    options: ConfirmOption[],
): void {
    if (Platform.OS !== 'web') {
        Alert.alert(title, message, options as any);
        return;
    }
    // Pick the non-cancel option as the affirmative action.
    const affirmative = options.find(o => o.style !== 'cancel') ?? options[options.length - 1];
    const cancel = options.find(o => o.style === 'cancel');
    // eslint-disable-next-line no-alert
    const ok = window.confirm(`${title}\n\n${message}`);
    if (ok) {
        void affirmative?.onPress?.();
    } else {
        void cancel?.onPress?.();
    }
}
```

Now in `app/(tabs)/spending.tsx::handleDeletePot` (line ~232) and `app/(tabs)/goals/index.tsx::handleDeleteGoal` (line ~110), replace `Alert.alert(...)` with `confirmAction(...)`. Keep the same title/body/buttons signature.

Verify on web: tap Delete on a pot, accept the confirm, pot disappears. Same for a goal.

### Fix 3 — Pot withdraw confirmation questions

The user wants an explicit "what / why" step before withdrawing — to slow them down so they don't drain a savings pot impulsively. Implement this as a small intermediate modal/sheet between the existing amount entry and the actual withdraw call.

Build `components/WithdrawConfirmSheet.tsx` — a bottom sheet (use `@gorhom/bottom-sheet` for consistency) that shows:

1. **Reason** — chip list (single-select), values from `lib/withdrawalReasons.ts`:
   - `Emergency`, `Bill due`, `Planned purchase`, `Changed my mind`, `Other`
2. **Acknowledge** — checkbox: "I understand this resets progress toward this pot's purpose."
3. **Continue / Cancel** buttons. Continue is disabled until reason + checkbox are set.

The sheet exposes a `onConfirm(reason: string)` callback. In `spending.tsx::handleAmountSubmit`, BEFORE the biometric auth, intercept the `mode === 'withdraw'` path:
- Save the pending withdraw details to state (`pendingWithdraw: { amount, potId, potName } | null`)
- Open the confirm sheet
- On confirm: continue to the existing biometric auth + `withdrawFromPot` call. Pass the chosen `reason` to analytics: `Analytics.potWithdrawn({ amount, pot_name, reason })` — extend the analytics call if the type doesn't already accept it.
- On cancel: clear pending state, close sheet, do nothing.

Persist the reason ONLY in analytics — don't add DB columns. (`Analytics` lives at `lib/analytics.ts`.)

### Edge cases & polish
- Web shim: must run BEFORE `@gorhom/bottom-sheet` is imported anywhere in the tree. Putting it at the top of `app/_layout.tsx` works because that's the root entry. If it doesn't (rare module-resolution order issue), move it into its own file `lib/web/bottomSheetShim.ts` and import that as the first import in `app/_layout.tsx`.
- WithdrawConfirmSheet on Web: `BottomSheetTextInput` won't be used (no text input in this sheet — just chips + a checkbox), so this should work cleanly even before/after the shim.
- Goal delete already uses `useGoals().deleteGoal` (line 120). Don't change `deleteGoal` itself — just wrap the call site in `confirmAction`.

## Acceptance
- ✅ No `currentlyFocusedInput is not a function` errors in browser console during any flow.
- ✅ Add Debt sheet's "Done" button dismisses the sheet on the first tap, every time.
- ✅ Delete a pot on Web — works. Delete a goal on Web — works.
- ✅ Tap Withdraw on a pot — confirm sheet opens. Continue disabled until reason + checkbox set. Cancel closes cleanly. Continue proceeds to biometric auth → actual withdraw.
- ✅ Analytics for withdraw includes the chosen reason.
- ✅ Native (iOS sim or Android emulator) regression check: all of the above still work as before (Alert.alert path on native).
- ✅ `npx tsc --noEmit --skipLibCheck` clean.

## Verification
Run `npm run web` (or `npx expo start --web`). Test the three flows above. Also test the Add Transaction sheet (`TransactionBottomSheet`) — it also uses `BottomSheetTextInput` and the shim should make its inputs work cleanly on Web too.

## Commit conventions
Branch off `v2-deploy`. Conventional Commits — see `git log --oneline -10` for style. Suggested: `fix(web): shim BottomSheetTextInput focus state`, `fix(pots): web-compatible delete confirmation`, `feat(pots): withdrawal reason confirm step`.
