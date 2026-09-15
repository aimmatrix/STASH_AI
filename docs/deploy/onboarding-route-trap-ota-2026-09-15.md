# OTA: free the accounts trapped on the onboarding screen — 15 September 2026

**Staged, not fired.** Commit `0ca91616` on `main`. This reaches real users the moment it is published, so it is left for you to run.

It supersedes `paywall-annual-ota-2026-09-15.md`: one `eas update` now carries both, plus everything else on `main` since the 14 September update. See *What else rides along*.

## What it fixes

A user with a real account and `has_completed_onboarding = false` was replaced back to `/(auth)/onboarding` on **every** navigation. Tapping "Log in" on the onboarding welcome screen replaced to `/login`, and the guard replaced straight back inside the same tick — so the screen never appeared to move. Nothing about it reads as a redirect; it reads as a dead button, which is exactly how it was reported.

Evidence, not inference:

| | |
|---|---|
| Round-trips recorded | 43 `$screen /login` → `$screen /onboarding` pairs ≤2s apart, PostHog, since 15 August |
| Users affected in telemetry | 5 — one of them hit it 22 times in a single sitting, another 13 times on 2.2.5 today |
| App versions | 2.1.8, 2.1.10 and 2.2.5 — this is not a 2.2.5 regression, it is long-standing |
| Accounts sitting in the trapped state right now | **55** real (non-anonymous) accounts, 8 created in the last 60 days, newest today |
| Confirmed against | `profiles` joined to `auth.users` for the user seen bouncing today: real account, `has_completed_onboarding = false` |

The guard's only escape hatch covered anonymous statement-scan sessions (`isAnonymousUser && inAuthGroup && inLogin`), so every real account stayed stuck.

Not finishing onboarding should keep you **out of the app**. It must never pin you to one screen. Every auth screen a person can deliberately walk to is still outside the app, so standing there is now allowed: `onboarding`, `login`, `signup`, `verify-email`. `confirm-email` is deliberately still redirected — it establishes the session and hands off to onboarding by design.

Second fix in the same commit: the welcome screen lit the goal row you tapped and then swallowed every further tap, so any failure to advance was permanent and silent. It re-arms after 1.2s if the next screen has not taken over.

## How it reaches people

`fallbackToCacheTimeout: 0`, so the app never blocks on an update at launch: it downloads in the background and applies on the **next** launch. A trapped user's first launch after you publish is still trapped; their second is fixed. Nobody needs the App Store — every affected user already has the app installed, so no new binary is required for this.

## Preconditions, all verified 15 September

| Check | Result |
|---|---|
| `app.json` version vs live App Store version | 2.2.5 == 2.2.5 (iTunes lookup, `&country=gb`) — the update will reach users |
| `runtimeVersion` policy | `appVersion` — a version mismatch would silently reach nobody |
| Update URL configured | yes |
| Gate | tsc 0 errors, expo lint clean, 386 suites / 7785 tests |
| Regression test | `__tests__/authRoute.test.ts` — verified failing against a replica of the old guard (it returned `/(auth)/onboarding` for login, signup and verify-email), passing after |
| Working tree | only `supabase/functions/review-ask-email/index.ts` is modified; a server function, unreachable from the Metro entry point, so it does not enter the bundle |

`eas update` bundles the **working tree, not the commit**. Confirm `git status` still shows nothing bundleable before publishing.

## What else rides along

Ten commits since the 14 September update (`8cedb08b`). A single `eas update` ships all of them:

- `0ca91616` this fix
- `86119e68` shopping lists — a whole new feature
- `ba152ca1` `5a5cc406` `d73d15cd` `9b5d51f2` Solon characters, real ElevenLabs voices, loudspeaker routing
- `00622ea1` the paywall annual-plan fix (previously staged, never fired)
- `2de62385` student-pricing enablement gate

Shipping a new feature in the same breath as a critical fix is your call, not the fix's. If you would rather not, the alternative is a branch with only `0ca91616` on top of `8cedb08b` — say so and it can be staged that way.

## Publish

```bash
eas update --channel production --environment production --message "Free accounts trapped on the onboarding screen; restore annual plan on paywall"
```

`--environment production` is not optional: without it there is no `.env` at manifest evaluation and the PostHog and AppsFlyer keys silently vanish from the published manifest (this happened on 12 September). Afterwards, curl the served manifest and confirm `extra.expoClient.extra` still carries them.

## Verify after publishing

- Re-run the bounce query: `$screen` events ordered by `distinct_id, timestamp`, looking for `/login` → `/onboarding` neighbour pairs ≤2s apart. It should stop producing new rows a launch or two after the rollout.
- The 55 trapped accounts are not migrated by this — they are freed, not finished. They still have `has_completed_onboarding = false` and will land back in onboarding on open; the difference is that they can now reach login and sign in as themselves. Whether to reach out to that cohort is a separate decision.
