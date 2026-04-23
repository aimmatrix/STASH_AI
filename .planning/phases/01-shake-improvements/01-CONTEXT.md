# Phase 01: Shake Improvements — Context

**Gathered:** 2026-04-20
**Status:** Ready for planning

<domain>
## Phase Boundary

Improve shake-to-log-expense so it only fires on deliberate 3-shake gestures,
works reliably whenever the app is in the foreground (any screen), and sends a
best-effort notification when the app is backgrounded. No new UI surfaces —
only the detection logic and background notification path change.

</domain>

<decisions>
## Implementation Decisions

### False Triggers / Intentionality
- **D-01:** Require **3 shakes within 600ms**, each exceeding 2.0G magnitude.
  A single acceleration spike (phone pickup, drop, pocket movement) will NOT
  trigger — the user must deliberately shake back-and-forth 3 times.
- **D-02:** Replace the single-spike detection in `handleAcceleration` with a
  rolling window counter: track timestamps of each qualifying spike; if 3 or
  more fall within a 600ms window, trigger.

### Sensitivity & Thresholds
- **D-03:** Individual shake threshold: **2.0G** (up from 1.8G).
- **D-04:** Foreground cooldown after trigger: **3 000ms** (up from 1 200ms).
- **D-05:** Background cooldown after trigger: **10 000ms** (up from 5 000ms).

### Background / Leaving the App
- **D-06:** Strategy = **both foreground always-on + background best-effort**.
  - Foreground: fires the Quick Expense modal (current behaviour, now with
    multi-shake guard).
  - Background: fires a local notification when OS allows brief background
    accelerometer access (Android more reliable, iOS best-effort). Already
    coded in `sendQuickExpenseNotification()`; no new notification plumbing
    needed — just keep it.
- **D-07:** Tapping the background notification must **deep-link directly into
  the Quick Expense modal** (not just open the dashboard). The `data.action =
  'quick_expense'` payload already exists in the notification — the root layout
  already handles it (`app/_layout.tsx` line ~129). Verify the handler works
  end-to-end; no new navigation plumbing expected.
- **D-08:** The promo nudge copy that says "no need to open the app" is
  misleading about background capability. Update copy to be honest: background
  shake triggers a notification; foreground shake opens the form instantly.

### Claude's Discretion
- Exact data structure for the rolling spike window (array of timestamps vs
  circular buffer) — choose the simpler approach.
- Whether to also add a small "ignore on resume" guard (e.g. 1s) in addition to
  multi-shake, as an extra layer — Claude's call.

</decisions>

<canonical_refs>
## Canonical References

### Shake detector
- `lib/shakeDetector.ts` — Full current implementation. All changes land here.
- `lib/shakePrefs.ts` — Pref storage; no changes expected.

### Integration points
- `app/_layout.tsx` lines 86-127 — Where the detector is started/stopped and
  the `onShake` callback is registered.
- `app/_layout.tsx` lines ~129+ — Notification tap handler for `quick_expense`
  action. Verify deep-link path works.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `Accelerometer.addListener` subscription already running at 10 Hz — no
  listener frequency change needed; 100ms intervals are sufficient to catch
  3 shakes in 600ms (each shake peak lasts >100ms).
- `AppState.addEventListener` already tracks foreground/background transitions.
- `sendQuickExpenseNotification()` already exists and handles background path.

### Established Patterns
- Module-level variables for detector state (`lastShakeAt`, `subscription`,
  `listeners`) — keep the same pattern, just add a spike-window array.
- Pub/sub `listeners` Set for shake callbacks — no changes needed here.

### Integration Points
- Root layout `_layout.tsx` starts/stops detector on auth + pref changes —
  no changes needed there.
- `QuickExpenseModal` opens via `setQuickExpenseVisible(true)` in `_layout.tsx`
  — no changes to modal itself.

</code_context>

<specifics>
## Specific Ideas

- The rolling window approach: keep a small array of recent spike timestamps
  (e.g. max 10 entries, prune anything older than 600ms on each event).
  When the array has ≥ 3 entries, trigger and reset the array.
- Do NOT reset `lastShakeAt` on every spike — only reset after a full 3-shake
  trigger fires (so a partial 2-shake burst that times out doesn't block the
  next attempt).

</specifics>

<deferred>
## Deferred Ideas

- Sensitivity settings in the UI (let user adjust threshold) — separate phase
  if ever needed.
- True background shake via a native module — would require ejecting from Expo
  managed workflow. Out of scope.

</deferred>

---

*Phase: 01-shake-improvements*
*Context gathered: 2026-04-20*
