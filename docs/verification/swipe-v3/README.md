# Default swipe onboarding — verification

Branch: `codex/swipe-onboarding-default`
Base: current fetched `origin/main`, `9e5f427640973544667e23e81a0aee101c8091e6`.
Worktree: `/Users/ammad/.codex/worktrees/swipe-onboarding-default/STASH_AI-main`.

The default for new drafts is the six-habit v3 flow. `STASH_SWIPE_ONBOARDING=0` selects Questions for new drafts; existing drafts retain their recorded flow. The rollback value is optional but is included in the OTA receipt hash and stripped from the inherited shell before fetching production configuration. No build, commit, push, submission, OTA preparation or publication was performed. `package.json` and dependencies are unchanged. The original working tree and shared demo simulator were left intact.

## Decisions

- **Due dates:** v3 asks no due dates on cards, matching the lab. Bills reserve `max(1, ceil(days / 31))` clearly labelled estimates, dated at the end of successive calendar months (capped at the selected payday). A statement row reduces only the estimate in its own calendar month and never creates future payments. Existing v2 drafts retain their confirmed monthly anchors.
- **Statement step:** omitted from new v3 to keep the short sequence and one primary action. Existing v2 drafts retain their optional statement/manual extras screen and tests.
- **Currency:** an incomplete account's profile currency takes precedence before confirmation; device currency is the fallback. Everyone confirms currency before balance. GBP uses the existing neutral typical costs; other currencies require actual amounts rather than treating UK prices as local prices. Currency changes clear old monetary assumptions. A confirmed currency is not overwritten by a late profile response.
- **Plan editing:** spending suggestions use monthly cost × days / 30.44, rounded to whole units for the lab's sliders; monthly bill sliders cap at three times the typical amount. Foreign-currency manual entry has an independent validation ceiling and establishes its slider baseline. Daily allowance remains floored to pence. Spending selections save as category budgets; translated payment names never decide their category.

## Checks

| Check | Result |
| --- | --- |
| Onboarding, math, persistence, draft, rollback, translation, route and budget tests | 848 tests across 11 suites passed |
| `npm run test:release` | 23 tests across 3 suites passed |
| Screen/i18n rerun after large-text adjustment | 607 tests across 2 suites passed |
| TypeScript | Passed |
| Changed-file ESLint | 0 errors; inherited test import/unused-variable warnings remain |
| `git diff --check` / dependency diff | Passed / no dependency changes |
| Adversarial review | Three passes; final verdict **approve**, no material findings. Fixed foreign-currency typing, rollback receipt sealing and localized budget categorization. A final large-text presentation adjustment was made afterward and screen tests rerun. |

Tests include in-file `TZ=Europe/London` with an actual offset-change assertion, 1/31/32/62/63/182-day periods, zero and maximum balances, consecutive numeric keystrokes, invalid edits, six-card undo/resume, existing Questions and v2 resumes, profile-currency hydration, statement deductions and all seven translated saves. Existing pure route-guard tests confirm an incomplete real account remains on onboarding; no route changes were needed.

## Simulator evidence

Isolated simulator: **Stash Swipe v3 QA**, iPhone 17 Pro / iOS 26.4, `FF0ECFB7-4131-4738-AF38-C3319D29B99D`.
The existing development binary (runtime 2.3.0) loads Metro on port 8082 from this worktree. This is a development preview, not release-device/runtime validation.

Verified on this simulator: all six cards via Yes/No buttons, mixed answers, back through every stage, kill/relaunch on the third card, zero balance with tomorrow selected, maximum balance without cropped digits, EUR selection before balance, manual EUR rent/spending entry, two monthly reservations over 40 days, the existing save/signup screen, background/foreground, and large-text remeasurement. Text size was restored to its original `large` setting. The finished EUR preview is left open.

- [Animated intro](intro.png), [short animation recording](intro-motion.mp4)
- [Swipe card](swipe-card.png)
- [Large balance](large-balance.png)
- [EUR plan](eur-plan.png)
- [Save handoff](save-handoff.png)
- [Large accessibility text](accessibility-text.png)

PostHog project **156279** was queried through its API after simulator use. The saved query result [posthog-events.json](posthog-events.json) confirms `onboarding_started`, `onboarding_step_viewed`, `onboarding_step_completed`, `onboarding_drop_off`, reveal/signup views and 12 button answers, all with `flow_variant: swipe` and `flow_version: v8_swipe3`. No synthetic events were inserted. Hard termination is not counted as a background event.

## Remaining verification

- Physical card swipes, slider dragging and scrolling to the final 26-week date could not be verified with this automation interface: its drag attempts behaved as taps, and scrolling did not move the simulator content. The 182-day boundary and all calendar expansion steps pass rendered/pure tests. Real-phone iOS touch is untested.
- Actual fresh-account save and paywall completion remain unverified. The supplied QA login returned “Invalid login credentials.” New-password entry/submission requires the owner to complete the signup UI. No account was created, no existing account's plan was changed, and no shared-demo sign-out occurred.
- Large-text cold launch and dynamic remeasurement were checked; VoiceOver traversal and every expanded screen at the largest text size still need hands-on checking. At large sizes, content scrolls while the primary action remains fixed.
- A second empty preview simulator could not install due to host disk space and was removed. Only the successful QA simulator remains from this work.

Before release, validate touch and the authenticated handoff on a compatible release device, then follow `docs/deploy/ota-safety.md` with explicit owner authorization.
