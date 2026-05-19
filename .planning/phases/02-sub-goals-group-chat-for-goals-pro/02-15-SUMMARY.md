---
phase: 02
plan: 15
subsystem: push-notifications
tags: [push-notifications, deep-link, navigation, expo-router]
requires:
  - "app/_layout.tsx::handleTypedNotificationTap (existing branches for card_due, card_alert, friend_*)"
  - "notify-goal-chat-message edge function emits data.type='goal_chat_message', data.goal_id=<uuid>"
provides:
  - "Deep-link route: notification tap (type=goal_chat_message) → /goal-chat/{goal_id}"
  - "NotificationData union member: { type: 'goal_chat_message'; goal_id: string }"
affects:
  - "app/_layout.tsx (only — added union member + branch; no other handlers changed)"
tech-stack:
  added: []
  patterns:
    - "router.push(`/goal-chat/${goalId}` as Href) with Linking.openURL('stashai:///goal-chat/...') cold-start fallback (mirrors navigateToCreditCard)"
key-files:
  created: []
  modified:
    - path: "app/_layout.tsx"
      change: "Added 'goal_chat_message' to NotificationData discriminated union and corresponding branch in handleTypedNotificationTap"
decisions:
  - "Used string-literal pathname + `as Href` cast (matches existing file style: card_due, friend_request)"
  - "Cold-start fallback uses `stashai:///goal-chat/<id>` triple-slash scheme (matches card_due fallback `stashai:///credit-card/<id>`)"
metrics:
  duration: "~5m"
  completed: "2026-05-16"
  tasks: 1
  files_modified: 1
---

# Phase 2 Plan 15: Chat Tap Deep-Link Summary

Wired the `goal_chat_message` push-notification type into the existing `handleTypedNotificationTap` discriminated-union router in `app/_layout.tsx`, so tapping a chat notification deep-links the user to `/goal-chat/{goal_id}` on both warm and cold-start paths.

## What Was Built

1. **Union member** (line 91): Extended `NotificationData` with `{ type: 'goal_chat_message'; goal_id: string }`.
2. **Tap branch** (lines 157–164): Added the routing branch after the existing `friend_request`/`friend_accepted` branch and before the implicit fall-through. Validates `goal_id` is a string; uses `router.push` with `Linking.openURL` cold-start fallback (identical pattern to `navigateToCreditCard`).
3. Both warm (`addNotificationResponseReceivedListener`, line 361) and cold-start (`getLastNotificationResponseAsync`, lines 347 + 382) entry points already delegate to `handleTypedNotificationTap`, so no listener wiring was needed — the new branch is reached automatically.

## Verification

- `grep -c "goal_chat_message\|goal-chat" app/_layout.tsx` → **5** (success criterion requires ≥ 2)
- Existing branches (`card_due`, `card_alert`, `friend_request`, `friend_accepted`, `large_transaction`, `goal_payout`, `goal_payout_cancelled`) untouched.
- `shared_goal_contribution` branch is NOT currently present in `handleTypedNotificationTap` — per plan ("if not present, add one… If that already works correctly today… leave it alone"), this is left untouched to avoid regressing the existing `notify-goal-contribution` deep-link pathway that pre-dates this phase. If a future plan needs it routed via the typed handler, that's a separate change.
- Splash, BiometricVault, `/join` parsing, Siri Shortcut routing untouched.

## Decisions Made

| Decision | Reason |
|---|---|
| String-literal `as Href` cast instead of object `{ pathname, params }` form | Matches existing file style (`router.push('/(tabs)/friends' as Href)` and `router.push(\`/credit-card/${accountId}\` as Href)`). Consistency over micro-typedness. |
| Triple-slash `stashai:///goal-chat/<id>` fallback scheme | Matches `navigateToCreditCard`'s `stashai:///credit-card/<id>` pattern. Double-slash was used in the plan example but the file convention is triple-slash. |
| Did NOT add `shared_goal_contribution` branch | Plan explicitly says "leave it alone" if already working. |

## Deviations from Plan

### Auto-fixed Issues

**1. [Style consistency] Switched from object pathname to string-literal pathname**
- **Found during:** Task 1 (mid-implementation review)
- **Issue:** Plan example used `router.push({ pathname: '/goal-chat/[id]', params: { id: data.goal_id } })`. While valid, the rest of the file uses string-literal templates with `as Href` (see lines 121, 151).
- **Fix:** Used `router.push(\`/goal-chat/${goalId}\` as Href)` to match file convention.
- **Files modified:** `app/_layout.tsx`
- **Commit:** (not committed per instructions)

**2. [Style consistency] Triple-slash deep-link scheme**
- **Found during:** Task 1
- **Issue:** Plan example used `stashai://goal-chat/...`; existing file uses `stashai:///credit-card/...` (triple slash).
- **Fix:** Aligned to triple-slash for consistency.
- **Files modified:** `app/_layout.tsx`

Both are minor cosmetic alignments; behavior identical.

## Known Stubs

None. The handler is fully wired; the destination route `/goal-chat/[id]` is implemented (Stack.Screen registered at line 452) per anatomy.md entry.

## Files

**Modified:**
- `/Users/ammad/Downloads/Projects/STASH_AI-v2/app/_layout.tsx`

**Created:** none.

## Self-Check: PASSED

- `app/_layout.tsx` exists and contains `goal_chat_message` union member + branch (5 matches for `goal_chat_message|goal-chat`).
- Plan success criterion (`grep -c >= 2`) satisfied.
- No commits made (per execution instructions: "Do NOT commit").
