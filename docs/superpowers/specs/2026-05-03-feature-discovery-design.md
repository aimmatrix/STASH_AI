# Feature Discovery & Review-Prompt System — Design

**Date:** 2026-05-03
**Status:** Approved (brainstorming complete, awaiting implementation plan)
**Owner:** Ammad

## Problem

Stash AI has shipped a large surface area of features that real users do not discover on their own:

- **Bank-statement import → automatic subscription detection.** Buried behind the dashboard's "Import History" pill (which IS the bank-import screen — see cerebrum 2026-05-03). Users with zero subscriptions see an empty carousel and add things one-by-one.
- **Siri Quick Expense / Quick Subscription Shortcuts.** Set-up instructions exist only inside `app/(tabs)/profile.tsx:854` as a small card; most users never scroll there.
- **Shared goals.** The "Convert to shared goal" entry point is a long-press on a goal in `app/(tabs)/goals/index.tsx:129` — completely invisible until discovered by accident.
- **App Store rating.** No `expo-store-review` integration today; we never ask, even after big "win" moments.

Atlas chat already has an `APP KNOWLEDGE` + `TROUBLESHOOTING` block in the `gemini-proxy` system prompt (cerebrum 2026-05-02), but it has not been audited against the current feature set and is missing several of the items above.

## Goals

1. Surface each hidden feature at the moment it is most useful, **without** building a tip-inbox or a coach-mark tour.
2. Ask for App Store reviews only at positive moments, well within Apple's 3-prompt-per-365-days cap, and never after errors.
3. Make Atlas chat the in-app source of truth for "how do I…" questions about every major feature.
4. Lay infrastructure (`useFeatureNudge`, `lib/featureNudges.ts`) that future features can plug into in one line.

## Non-Goals

- No notification-center inbox.
- No first-run interactive coach-mark tour.
- No A/B testing framework — we measure via PostHog and iterate.
- No new Pro upsell logic beyond what `ProGate` already provides.

## Approach Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Discovery shape | Contextual nudges only | Lowest annoyance, highest at-the-moment conversion. |
| Frequency | Strict "show once, never again" per nudge | Empty-state CTAs may re-appear if the underlying state stays empty (e.g. zero subscriptions); inline tips fire once max. |
| Review timing | Positive moments only | Highest 5-star yield. Goal completion, first payday, first bank import, 7-day streak. Never on first launch, never after a crash. |
| Atlas sync | Audit + extend the existing prompt | No new envelope, no DB changes — pure prompt content additions inside the existing `type:"chat"` reply. |

---

## Architecture

### Shared infrastructure

`lib/featureNudges.ts`
```ts
export const NUDGE_KEYS = {
  importSubsToFindThem:   'importSubsToFindThem',
  siriQuickExpense:       'siriQuickExpense',
  shareGoalsWithFriends:  'shareGoalsWithFriends',
} as const;
export type NudgeKey = typeof NUDGE_KEYS[keyof typeof NUDGE_KEYS];

export async function hasSeenNudge(userId: string, key: NudgeKey): Promise<boolean>;
export async function markNudgeSeen(
  userId: string,
  key: NudgeKey,
  reason: 'dismissed' | 'acted',
): Promise<void>; // also fires Analytics event
export async function resetAllNudges(userId: string): Promise<void>; // QA helper
```

Storage key shape: `@stashai:nudge_seen:{userId}:{nudgeKey}` — mirrors the AI Whisper / `lib/biometricPrefs.ts` pattern. Per-user so a shared device doesn't carry state between accounts.

`hooks/useFeatureNudge.ts`
```ts
export function useFeatureNudge(key: NudgeKey, opts?: { enabled?: boolean }): {
  visible: boolean;       // true once mount-time check completes AND nudge unseen AND opts.enabled !== false
  dismiss: () => void;    // sets visible=false synchronously; persists in background
  markActed: () => void;  // sets visible=false synchronously; persists in background
};
```

Read happens once on mount via the user from `AuthContext`. Optimistic local state — no flicker.

### `<FeatureNudgeCard/>` component

`components/FeatureNudgeCard.tsx`
```tsx
type Props = {
  emoji: string;
  title: string;
  body: string;
  ctaLabel: string;
  onPressCta: () => void;
  onDismiss: () => void;
  variant?: 'card' | 'inline-strip';
};
```

Two visual variants:
- **`card`** — full-width rounded card, used for Subscriptions empty state and Goals tab banner.
- **`inline-strip`** — single-line tip strip with emoji + text + ✕, used inside `TransactionBottomSheet` and `QuickSubscriptionModal`.

Wrapped in an `ErrorBoundary` slice so a render bug never takes down the host screen (Subscriptions tab, Goals tab, Transaction sheet).

---

## The Four Nudges

### 1. Subscriptions empty → "Find your subscriptions automatically"

- **Surface:** `components/SubscriptionCarousel.tsx` empty-state branch.
- **Gate:** `subscriptions.length === 0 && !hasSeenNudge('importSubsToFindThem')`.
- **Variant:** `card`.
- **Copy:**
  - Title: "Find your subscriptions automatically"
  - Body: "Don't add them one by one — upload a recent bank statement and we'll detect every subscription you have."
  - CTA: "Import a statement"
- **CTA action:** Opens the dashboard's existing "Import History" modal (which is `BankImportScreen`). For the user already inside the carousel, navigate to `(tabs)/index` and trigger the modal open via a new event in `lib/quickSubscriptionEvents.ts`-style pub-sub (`requestImportHistoryOpen()` / `subscribeToImportHistoryOpen()`).
- **Pro-gating:** PDF/CSV import is Pro. Free users see the same nudge; CTA opens `ProPaywallModal`. Same pattern as `ProGate`.

### 2. Quick Expense → "Log expenses with Siri" (iOS only)

- **Surface:** `components/TransactionBottomSheet.tsx` — inline strip rendered above the form fields.
- **Gate:** `Platform.OS === 'ios' && !hasSeenNudge('siriQuickExpense')`.
- **Variant:** `inline-strip`.
- **Copy:** "💡 Say *Hey Siri, log expense* from anywhere — set it up in 30 seconds →"
- **CTA action:** Opens a new `<SiriShortcutSetupSheet/>` with step-by-step setup instructions.
- **Auto-mark-acted:** Mark `acted` the first time the deep-link `stashai://quick-expense` fires for this user (regardless of whether they tapped the nudge). This avoids re-showing the tip to a user who already discovered the shortcut on their own.

### 3. Goals tab → "Save with friends"

- **Surface:** `app/(tabs)/goals/index.tsx` — banner row above the goal grid.
- **Gate:** `goals.some(g => !g.invite_code) && !goals.some(g => g.invite_code) && !hasSeenNudge('shareGoalsWithFriends')`. (At least one solo goal AND no shared goals.)
- **Variant:** `card`.
- **Copy:**
  - Title: "Saving with friends?"
  - Body: "Turn any goal into a shared goal — they get an invite code and can chip in too."
  - CTA: "Try it"
- **CTA action:** Re-uses the existing "Turn this into a shared goal?" alert flow at `goals/index.tsx:129` for the most-recently-touched solo goal.

### 4. Quick Subscription → smaller Siri mention

- **Surface:** `components/QuickSubscriptionModal.tsx` — same `inline-strip` variant as #2.
- **Gate:** `Platform.OS === 'ios' && !hasSeenNudge('siriQuickExpense')` — shares the **same storage key** as #2 so a user who learns the Siri setup once never sees it again on either modal.
- **CTA action:** Same `<SiriShortcutSetupSheet/>` as #2; the sheet covers both shortcuts.

### Shared `<SiriShortcutSetupSheet/>`

`components/SiriShortcutSetupSheet.tsx` — extracts the setup copy currently duplicated in `app/(tabs)/profile.tsx:858` and `:867`. The profile screen also imports this sheet so we have a single source of truth. Sheet covers both Quick Expense and Quick Subscription as a tabbed/segmented view.

---

## Review Prompt

`lib/reviewPrompt.ts` wraps `expo-store-review`.

```ts
export type ReviewTrigger =
  | 'goal_completed'
  | 'first_payday'
  | 'first_bank_import'
  | 'streak_7d';

export async function maybeRequestReview(trigger: ReviewTrigger): Promise<void>;
```

### Internal gating (all must pass)

1. `StoreReview.isAvailableAsync()` returns true.
2. `@stashai:review_last_prompt_at` (if set) is ≥ 90 days ago. Gives the OS 3-per-year cap headroom.
3. `@stashai:review_acted` is `false` (only flips via a future thanks-deep-link; never automatically).
4. No Sentry error captured in the last 5 minutes (sad-path guard).
5. Trigger-specific gate:
   - `goal_completed` → first goal completion ever (`@stashai:review_seen_triggers` Set does not contain it).
   - `first_payday` → only fires once.
   - `first_bank_import` → only fires when ≥ 3 subscriptions detected (real value moment).
   - `streak_7d` → install ≥ 7 days ago AND `transaction_count ≥ 5` AND no other trigger has already fired.

If all gates pass: call `StoreReview.requestReview()`, write `review_last_prompt_at = now`, append trigger to `review_seen_triggers`. Fire `review_prompt_requested` analytics event. If any gate fails, fire `review_prompt_skipped` with the reason.

### Trigger wire-up

| Trigger | Site | Notes |
|---|---|---|
| `goal_completed` | `app/(tabs)/goals/[id].tsx` contribution flow when `currentAmount >= targetAmount` flips | Wait 2s after the celebration animation so it doesn't collide with confetti. |
| `first_payday` | `components/PaydaySuccessModal.tsx` `onDismiss` | After the modal closes the first time. |
| `first_bank_import` | `components/BankImportScreen.tsx` after `handleApplyToProfile` succeeds with `subscriptions.length >= 3` | Wait until after the success toast clears. |
| `streak_7d` | `app/_layout.tsx` foreground-resume effect | Lightweight one-shot check per launch. `install_date` from `auth.user.created_at` (already in `AuthContext`). `transaction_count` from a `supabase.from('transactions').select('id', { count: 'exact', head: true })` query — cheap, head-only, no row payload. |

---

## Atlas Prompt Audit & Extension

**File:** `supabase/functions/gemini-proxy/index.ts`, inside the `atlas_chat` system prompt's `APP KNOWLEDGE` and `TROUBLESHOOTING` blocks.

**No envelope, schema, client, or DB changes** — pure prompt content additions inside the existing `type:"chat"` reply path.

### Audit checklist

| Feature | Atlas should be able to say |
|---|---|
| Bank import → subscription detection (Pro) | "Upload a bank PDF or CSV from the dashboard's Import History pill — I'll find your subscriptions automatically. Pro feature." |
| Backfill (last-30-days, free) | "You can manually log past transactions up to 30 days back from the same Import History screen — top card. Free for everyone." |
| Siri Quick Expense | Step-by-step setup (Open Shortcuts app → New → search 'Stash AI' → pick Quick Expense → name 'Log expense'). Mention `stashai://quick-expense` for power users. |
| Siri Quick Subscription | Same flow, picks Quick Subscription instead. |
| Shared goals — create | "Long-press any goal → 'Convert to shared goal' → I'll generate an invite code you can text to anyone." |
| Shared goals — join | "Tap the 'Join shared goal' icon on the Goals tab and paste the 6-character code, or tap the friend's `stashai://join-goal/XXX` link. Free users can join 1 shared goal." |
| Free-trial tracking | "When you add a subscription, toggle 'Free trial' and pick the trial-end date — I'll remind you 3 days and 1 day before it converts." |
| Biometric lock toggle | "Profile → Security → toggle Face ID / Touch ID." |
| Pull-to-refresh | "Swipe down on the dashboard to refresh balances and get a fresh AI Whisper insight." |
| Shake to log expense (Pro) | Verify the existing claim still matches `lib/shakeDetector.ts` thresholds. |
| Weekly Recap (Pro) | Verify accuracy. |
| Audit screen (Pro) | Verify accuracy. |

### Two new guard rules in the prompt

1. "If a user asks about a feature you don't recognise, say so plainly and point them at `support@astraai.co.uk` — never invent steps."
2. "When mentioning Pro features to a user whose context shows `is_pro: false`, end with one sentence about upgrading. Don't paywall — just inform."

---

## Analytics

PostHog events (matching `Analytics.*` pattern):

- `feature_nudge_shown` — `{ key, surface }`
- `feature_nudge_dismissed` — `{ key, surface }`
- `feature_nudge_acted` — `{ key, surface }` *(conversion event)*
- `review_prompt_requested` — `{ trigger }`
- `review_prompt_skipped` — `{ trigger, reason: 'gate_failed_<n>' | 'os_unavailable' | 'within_90d' }`

Without these we cannot tell — months from now — whether a given nudge is worth keeping.

## Testing

- `__tests__/featureNudges.test.ts` — `hasSeenNudge` / `markNudgeSeen` round-trip + per-user key isolation.
- `__tests__/reviewPrompt.test.ts` — table-driven gating logic; mock `expo-store-review` and `AsyncStorage`. Each gate failure produces the expected `skipped` reason; all passes produce `requested`.
- Manual QA: a "Reset feature tips" entry in profile (visible to all users, not just `__DEV__`) calling `resetAllNudges(userId)` — also useful as a power-user feature.

## Rollout Safety

- Every AsyncStorage read wrapped in try/catch; on read failure default to **don't show** (fail safe — better to skip a tip than crash a screen). Mirrors the cerebrum bug-164 lesson about discarding `{ error }` from supabase calls.
- Each `<FeatureNudgeCard/>` mount wrapped in `<ErrorBoundary>` so a render bug never takes down the host screen.
- Siri tip strip is `Platform.OS === 'ios'` gated — Android users never see it.
- Atlas prompt changes are pure additive content; no envelope or schema changes, so no client/DB version bump needed.
- Review prompt always passes through `maybeRequestReview` — no caller invokes `StoreReview.requestReview` directly. Single chokepoint for gating.

## Files Touched (estimate)

**New:**
- `lib/featureNudges.ts`
- `lib/reviewPrompt.ts`
- `hooks/useFeatureNudge.ts`
- `components/FeatureNudgeCard.tsx`
- `components/SiriShortcutSetupSheet.tsx`
- `__tests__/featureNudges.test.ts`
- `__tests__/reviewPrompt.test.ts`

**Modified:**
- `components/SubscriptionCarousel.tsx` — empty-state nudge.
- `components/TransactionBottomSheet.tsx` — Siri tip strip.
- `components/QuickSubscriptionModal.tsx` — Siri tip strip.
- `app/(tabs)/goals/index.tsx` — shared-goal banner.
- `app/(tabs)/goals/[id].tsx` — `goal_completed` review trigger.
- `components/PaydaySuccessModal.tsx` — `first_payday` review trigger.
- `components/BankImportScreen.tsx` — `first_bank_import` review trigger.
- `app/_layout.tsx` — `streak_7d` review check on foreground.
- `app/(tabs)/profile.tsx` — extract Siri instructions to `<SiriShortcutSetupSheet/>`; add "Reset feature tips" entry.
- `lib/quickSubscriptionEvents.ts` (or new sibling) — `requestImportHistoryOpen` pub-sub.
- `app/(tabs)/index.tsx` — subscribe to `requestImportHistoryOpen` to open the dashboard Import History modal.
- `supabase/functions/gemini-proxy/index.ts` — Atlas prompt audit + two new guard rules.

**Dependencies to install:**
- `expo-store-review` (new).
