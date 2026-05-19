---
phase: 02
plan: 15
type: execute
wave: 5
depends_on: ["02-13"]
files_modified:
  - app/_layout.tsx
autonomous: true
requirements: [D-19]
tags: [push-notifications, deep-link, navigation]
must_haves:
  truths:
    - "Tapping a goal_chat_message push notification navigates to /goal-chat/{goal_id}"
    - "Cold-start (app killed) and warm (app backgrounded) paths both route correctly"
    - "Existing notification types (card_due, card_alert, shared_goal_contribution, etc.) routing is NOT affected"
  artifacts:
    - path: "app/_layout.tsx"
      provides: "handleTypedNotificationTap branch for type === 'goal_chat_message'"
      contains: "goal_chat_message"
  key_links:
    - from: "Expo push data.type='goal_chat_message'"
      to: "/goal-chat/[id]"
      via: "router.push or Linking.openURL fallback"
      pattern: "router.push.*goal-chat"
---

<objective>
Wire the `goal_chat_message` notification type into the deep-link handler in `app/_layout.tsx` so taps land users on `/goal-chat/{goal_id}`. Mirror the existing pattern for `card_due` / `card_alert` / `shared_goal_contribution`.

Purpose: Push notifications are useless if tapping them doesn't take you to the chat.
Output: Single edit to the notification tap handler.
</objective>

<execution_context>
@$HOME/.claude/get-shit-done/workflows/execute-plan.md
@$HOME/.claude/get-shit-done/templates/summary.md
</execution_context>

<context>
@.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-CONTEXT.md
@app/_layout.tsx

<interfaces>
Per cerebrum entry on credit-card payment notifications (2026-05-11):
> Client tap handler lives in `app/_layout.tsx` — `handleTypedNotificationTap(data)` with discriminated-union type `NotificationData`, deep-links `card_due` → `router.push('/credit-card/<accountId>')` with `Linking.openURL('stashai:///credit-card/...')` as cold-start fallback. Both the warm `addNotificationResponseReceivedListener` and `getLastNotificationResponseAsync` cold-start paths now branch on `data.action` first (legacy quick-expense/weekly-summary) then fall through to typed `data.type` routing.

The new branch joins this discriminated union as `{ type: 'goal_chat_message', goal_id: string }`.

The notification was already extended to also include `goal_id` in the data payload (see plan 02-04 edge function).
</interfaces>
</context>

<tasks>

<task type="auto">
  <name>Task 1: Add goal_chat_message branch to handleTypedNotificationTap</name>
  <files>app/_layout.tsx</files>
  <action>
Open `app/_layout.tsx`. Locate `handleTypedNotificationTap` (per cerebrum, it exists with branches for `card_due`, `card_alert`, etc.). Add the `NotificationData` discriminated union to include:

```typescript
| { type: 'goal_chat_message'; goal_id: string }
```

And add the corresponding branch BEFORE the catch-all default:

```typescript
if (data.type === 'goal_chat_message' && typeof data.goal_id === 'string') {
    const path = `/goal-chat/${data.goal_id}`;
    try {
        router.push({ pathname: '/goal-chat/[id]', params: { id: data.goal_id } });
    } catch {
        Linking.openURL(`stashai://goal-chat/${data.goal_id}`).catch(() => {});
    }
    return;
}
```

Also extend the existing `shared_goal_contribution` branch (or, if not present, add one) to deep-link to `/(tabs)/goals/[id]` for `goal_id`. If that already works correctly today (the existing `notify-goal-contribution` pre-dates this phase), leave it alone — do not regress.

Do NOT touch BiometricVault, splash, deep-link parsing for `/join`, Siri Shortcut routing, or any other existing branch.
  </action>
  <verify>
    <automated>grep -q "goal_chat_message" app/_layout.tsx &amp;&amp; grep -q "goal-chat" app/_layout.tsx</automated>
  </verify>
  <done>Tap handler routes goal_chat_message taps to /goal-chat/{goal_id}; no other branches affected.</done>
</task>

</tasks>

<verification>
- New union member + branch present.
- Cold-start `Linking.openURL` fallback present.
</verification>

<success_criteria>
- `grep -c "goal_chat_message\|goal-chat" app/_layout.tsx` returns >= 2.
</success_criteria>

<output>
After completion, create `.planning/phases/02-sub-goals-group-chat-for-goals-pro/02-15-SUMMARY.md`.
</output>
