# Handoff — 2026-09-28: Friends card on Home

## Task state
- DONE + PUSHED: origin/main e7224d27 "design(home): Friends becomes a grid card beside Split Bills".
  - components/dashboard/FriendsHomeSection.tsx: new `FriendsHomeCard` (half-width grid tile,
    Users icon, "Friends", "Split bills & share goals", chevron, testID home-friends-row,
    route friendsRoute('home')). `FriendsHomeSection` now renders only FriendRequestHomeCard.
  - app/(tabs)/index.tsx: `<FriendsHomeCard />` right after `<SplitBillCard />` in the grid;
    the old QuietRow in the middle stack is gone.
  - __tests__/friendsEntryTracking.test.tsx: first test renders FriendsHomeCard.
- Worktree: ../STASH_AI-friends-card (branch design/friends-grid-card; node_modules symlink, .env copy).
  Safe to remove: `git worktree remove ../STASH_AI-friends-card`.
- Nothing in progress.

## Next step
- Ships only with the NEXT OTA/build. It is in NO prepared candidate (ota-yu2LuF, ota-nLyDgZ
  predate it). Follow docs/deploy/ota-safety.md (npm run ota:prepare / ota:publish); the user fires it.

## Decisions
- User asked: Friends as its own card next to Split Bills, not in the list with Shopping lists.
- Kept the friend-request card in the stack (a separate trial with its own rule).
- No friend count on the tile ("Friends 2" reads as "2 friends").

## Verification
- tsc 0 errors; eslint clean (one pre-existing warning in the test); friendsEntryTracking 10/10.
- Full jest: 581/582 suites pass; __tests__/splitNotifyRow.test.tsx fails only under the full run and
  passes alone with and without this change, so it's flaky and unrelated.
- Sim (wishlist-verify, iPhone 17 Pro) via worktree Metro on :8092: the card renders beside Split
  Bills, and tapping it opens Friends. Metro stopped; the temporary launch.json entry was removed.

## Gotchas this session
- The iOS Simulator MCP `screenshot` returned a STALE frame repeatedly; `xcrun simctl io <udid>
  screenshot` showed the real state. Tap coords are points (402x874 on iPhone 17 Pro).
- The main checkout is 158 commits behind origin/main, and its HANDOFF.md belongs to the retention session.
