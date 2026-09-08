# Budgeting flow improvements — 7 September 2026

Implemented against the ten requested areas:

1. **Logging:** the transaction sheet leads with a screenshot/receipt scanner. A daily reminder screen is reachable from the sheet and Profile notifications. Users choose a local time and opt in to a repeating reminder encouraging end-of-day screenshot catch-up. Explicit choices replace the legacy default check-in. Reminders are stored per user on this device and restored after sign-in when permission is already granted.
2. **Habit impact:** severe upward drift can surface a one-time actionable alert when its projected extra spending exceeds remaining plan headroom. It offers budget review or a specific Atlas discussion. Existing Pro eligibility remains. Watch-level drift stays inline. No budget changes happen without user action.
3. **Edit:** habit alerts, recalibration, budget rebalance, setup steps and transaction review are automatic contextual surfaces rather than editable widgets. Saved layouts drop those IDs from their editable/hidden lists.
4. **Discovery:** a prominent dashboard shortcut opens spending review and swaps. Smart Swap has a working default Atlas action even when its parent supplies no callback.
5. **Atlas recommendations:** the selected recommendation travels with the question. A trailing-30-day spending breakdown includes category amounts/shares and merchants within Other, excluding transfers, excluded transactions and foreign-currency rows. Independent context requests run concurrently. A queued question is visible immediately; real sending still waits for financial context, connectivity and entitlement checks. Failed context loading has retry and keep-as-draft actions. The server instruction requests a complete, quantified explanation rather than a generic summary.
6. **Student support:** situation, essential payment, next funding and desired help produce an editable draft using the student's own details. No eligibility or personal circumstances are invented, and nothing is sent automatically.
7. **Money stretch:** the dashboard allowance remains the main number. The stretch card becomes a compact plan-management surface while preserving top-up and completion flows.
8. **Goals:** weekly-pace advice opens an Atlas discussion with the goal's actual amounts/date. Past-due unfinished goals leave the default active list and top-goal tile, with a visible past-dates review toggle. Rescheduling restores them. Savings/history are not deleted; existing reserve logic already excludes overdue goals.
9. **Simulator:** conversational suffixes such as “how will that affect me” no longer masquerade as currency codes. Explicit hypothetical income is included, except money arriving after the purchase. Common relative horizons, weekends, weekdays and explicit ISO/day-month dates are resolved and displayed. Spendable current-account cash is included; savings accounts, locked pots, saved goals and credit limits are not added to it. Known recurring bills, subscriptions and planned outflows are reserved through at least 30 days or the later requested horizon. The result distinguishes cash from the remaining balance after bills and from the daily allowance. Unstated future salary and everyday spending are not assumed. The scenario is still a forecast, not a promise about every future cashflow.
10. **Social:** group challenges are hidden from Friends while existing data/routes remain. Friend listeners refresh when the realtime subscription becomes ready and on app foregrounding. A migration ensures friend_requests is in the realtime publication; participant RLS remains in force. Existing recipient push delivery remains best-effort.

## Validation

- 284 tests passed across 17 targeted suites, including screenshot reproduction, incoming-money timing, future recurring bills, reminder permissions/times, recommendation context, contextual alert actions, saved layout cleanup and overdue goal reservations.
- TypeScript check passed.
- iOS JavaScript bundle export passed.
- Lint: no errors; existing dashboard warnings remain.
- Live native UI verification was attempted but macOS ScreenCaptureKit failed to start capture (error -3811). Device notification delivery, actual tap-to-reply timings and live model response quality were not verified.

## Release work not performed

Deploy the updated `gemini-proxy` function and apply `20260907120000_friend_requests_realtime.sql` to the intended Supabase project, then distribute the updated client. These backend changes were prepared locally, not deployed. Other pre-existing pending migrations and unrelated workspace changes were left untouched.

After deployment, check a real recommendation-to-Atlas handoff, one recipient friend-request delivery, the chosen reminder time and scanner handoff, and the keyboard/safe-area layout on small iOS and Android screens. Simulation supports the date/amount forms described above; ambiguous scenarios may still need clarification.

## Follow-up: incomplete Atlas breakdown and zero daily/stretch allowance

- Atlas now repairs incomplete breakdown replies locally from the recorded trailing-30-day report, including category totals/shares and merchant amounts within Other. It gives an explicitly estimated saving experiment only for recognisable discretionary categories; otherwise it asks which purchase is optional rather than inventing savings. Different explicitly requested periods are not replaced with this report.
- The Atlas edge function now allows 8192 output tokens in both normal and tool-enabled chat and instructs the model to place the complete breakdown in the displayed text_reply field. This server change still needs deployment; the local fallback works independently of it.
- Stretch transaction queries now load exclude_from_budget, so the shared spend filter can exclude those entries rather than incorrectly draining the daily allowance.
- Stretch refreshes with dashboard data and pull-to-refresh. Failed stretch estimates show “Allowance unavailable” instead of £0; valid zero allowances are retained. Habit warnings do not use a failed estimate as zero headroom.
- Verification: 217 tests across six suites passed, including the screenshot-shaped incomplete response, excluded stretch transactions and unavailable-versus-zero rendering. TypeScript and lint passed (two pre-existing dashboard warnings). The particular simulator account balance has not been read, so its correct numerical allowance is not asserted here.
