# Stash size reveals and workout consistency — 17 October 2026

Implemented in the feature worktree; no live database migration or production update has been published.

## Experience

On entering Stash, an unseen size change shows a short message, holds the previous size for 1.2 seconds, then morphs to the new size over 2.4 seconds. The reveal completes at 4.2 seconds. Clothing uses the same geometry updates throughout. Growth is still paced to one stage per day. The size last seen is acknowledged only at completion and cached per account on this device, so an interrupted reveal remains pending. Older caches initialize without replaying old changes.

Completed workouts award progress after the exercise animation. Crossing a size threshold then triggers the slimming reveal. Repeated taps are disabled during workouts and reveals. An interrupted exercise does not call the completion RPC. The no-WebView fallback shows workout progress for ten seconds; a renderer error cancels an active workout. Reduced motion replaces the body morph with a discrete state change while keeping the message. Off-screen reveals stay pending.

## Progress rules

- First completed workout each local day: 4 fitness points, costs the existing 25 pet points.
- A workout the next consecutive day: +2 consistency bonus on that first session.
- Extra completed sessions: +1 fitness point each, free; maximum nine sessions and twelve fitness points per day.
- Every twelve fitness points offsets one spending-driven body-size stage. Fitness points remain in the rolling fourteen-day window; missing one day does not erase accumulated points.
- Three consecutive one-session days earn 16 fitness points. Nine sessions on an isolated day earn 12. Existing paid daily visits count toward this calculation.
- First-session cost and free extras remain visible. Detailed scoring is in “How workouts count,” with native disclosure accessibility. No new competing primary action was added.

The additive migration `20261017120000_stash_pet_workout_progress.sql` is required before these rules are available on the live backend. New clients fall back to the old once-daily RPC only if the new function is unavailable. Existing clients keep their original RPC. New completion requests are idempotent, serialize on the pet, enforce eligibility and a six-second interval, and forbid direct client table writes. The dev-only demo supports the new rules without touching a real account.

## Verification

- 93 tests passed across seven suites, including cache persistence/acknowledgment, delayed WebView readiness, off-screen/fallback reveals, fitness thresholds, API fallback and translations.
- TypeScript check passed.
- 4,968 actual-scene frame samples passed for growth and shrinkage at 30/60 fps, with and without reduced motion: old-size hold, monotonic interpolation, exact final size and one completion event.
- Local PostgreSQL-compatible execution of the migration passed: first charge, free extras, request replay, cooldown, daily cap, streaks, expiry, insufficient points, Baby/dead eligibility and database permissions. This used a disposable PGlite database, not production.
- iPhone 17 Pro simulator: nine complete star-jump sessions moved fitness from 0 to 12 and body size from 2 to 1, displayed the slimming popup, and kept the balance at 615 after the first 25-point charge.
- Default, workout-active, completed/daily-limit, disclosure and text fallback paths were checked. Labels wrap without fixed heights. Maximum dynamic-type device layout was not separately exercised; no known competing-action hierarchy conflict remains.

Reproduce scene checks with `node scripts/audit/check-stash-workouts.mjs`, then open `/progress`. Run SQL checks using `PGLITE_MODULE=/absolute/path/to/pglite/dist/index.js node scripts/audit/check-stash-workout-progress.mjs`.

## Facial reactions

The reveal now temporarily overrides the chosen face: growth uses wide eyes while looking down, surprise during the morph, then a shy smile; slimming uses focus, a cheer during the morph, then a contented smile. The saved face is never changed. Reduced motion keeps one expression per reveal. Battery emergencies still take priority.

Rebuilt both scene bundles. Seven targeted scene/bridge tests passed, and the 4,968-frame visual regression now also verifies expression phases, restoration of the selected face, and battery-warning precedence.
