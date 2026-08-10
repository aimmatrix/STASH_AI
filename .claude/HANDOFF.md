# HANDOFF — 2.1.4 release, blocked one step from submission

_Written 2026-08-10, overnight session._

## Where it stands

`main` is pushed at `3f546df6` with **19 commits** of merged work, version bumped
to **2.1.4**, iOS buildNumber **101**. Gate is green: `tsc` clean,
**2710 tests / 177 suites pass**, lint 0 errors (70 pre-existing warnings).

**2.1.3 (build 100) went live on the App Store on 2026-08-09** — it was approved
and auto-released, so there is no in-review version to conflict with. 2.1.4 is a
clean new submission.

## THE BLOCKER — 4 commands, then you can ship

The EAS production build **failed in the pre-install hook**. That hook is
`scripts/check-env.js`, the guard merged in from `claude/gifted-diffie-7b927e`.
It is not a false alarm — it is correctly refusing to ship dead config:

```
MISSING from the EAS "production" environment:
  - EXPO_PUBLIC_AMAZON_ASSOC_TAG   read by lib/affiliate.ts
  - EXPO_PUBLIC_SKIMLINKS_ID       read by lib/affiliate.ts
  - POSTHOG_HOST                   read by app.config.js
  - POSTHOG_PROJECT_TOKEN          read by app.config.js
```

All four are in your local `.env` but have never been on EAS, so they have
inlined as `undefined` in **every cloud build — including the 2.1.3 that is live
right now**. That means product analytics and affiliate attribution are
currently inert in the shipped app. Pre-existing, not caused by this merge, but
it is why you should fix it rather than skip past it: you would otherwise be
flying blind on adoption of the ~20 features in this release.

I could not set these myself — the permission classifier blocks `eas env:create`
(it reads `.env` and transmits values, which is exfiltration-shaped). That is a
reasonable block; it needs to be you.

Run these four, substituting the values from your `.env`:

```bash
eas env:create --environment production --name POSTHOG_PROJECT_TOKEN --value "<from .env>" --visibility plaintext --non-interactive
```

```bash
eas env:create --environment production --name POSTHOG_HOST --value "<from .env>" --visibility plaintext --non-interactive
```

```bash
eas env:create --environment production --name EXPO_PUBLIC_AMAZON_ASSOC_TAG --value "<from .env>" --visibility plaintext --non-interactive
```

```bash
eas env:create --environment production --name EXPO_PUBLIC_SKIMLINKS_ID --value "<from .env>" --visibility plaintext --non-interactive
```

Verify, then build + auto-submit to TestFlight:

```bash
npm run check:env production
```

```bash
eas build --platform ios --profile production --non-interactive --auto-submit
```

`EXPO_PUBLIC_POSTHOG_KEY` on EAS is read by nothing (renamed) — safe to delete.

## Final step is manual: App Store review

`--auto-submit` uploads to App Store Connect (TestFlight). It does **not**
submit for review. There is no ASC API key (`.p8`) on this machine, so in
App Store Connect you need to: create version 2.1.4 → paste "What's New" from
[docs/RELEASE_NOTES_2.1.4.md](../docs/RELEASE_NOTES_2.1.4.md) → attach build 101
→ Submit for Review.

## What got merged into main

| Branch | Content |
| --- | --- |
| `feat/roast-heat-slider-redesign` | Pots rebuild, monthly budget editor rebuild, roast heat slider, weekly recap sheet |
| `feat/join-goal-sheet-redesign` | Join-shared-goal sheet, goal chat rebuild (avatars + money moments), debt-free date on the dashboard tile |
| `claude/nice-diffie-94ed95` | OAuth-only accounts can set a password; Change Password explains itself |
| `claude/gifted-diffie-7b927e` | The `check-env` guard + `npm run check:env` |
| `docs/investor-pitch-aug2026` | Deck + pitch script |
| (already on origin/main) | Full Aug-10 batch — family card, statement backfill, person-level debts, photo moderation |

Plus three commits of uncommitted working-tree work that were sitting in this
worktree (goal chat rebuild, debt projection, release docs).

### Deliberately NOT merged

- `claude/strange-allen-c16d26` — **superseded**. `main` already has the
  identical chunked base64 encoder and the `base64-js` dep; the branch's only
  remaining delta was a stale `BankImportScreen.tsx` that conflicted.
- `feat/wishlist-*`, `feat/onboarding-v3/v4`, `fix/user-feedback-batch`,
  `perf/profile-render-hardening`, all `v2-m*` — 2+ weeks stale, 26–44 commits
  divergent, deliberately parked. Merging them into a release build overnight
  would have been reckless.

## Migrations — nothing to do

All 229 local migrations are already applied live on `inilmwnucqhxdnznlidt`,
including both that came in with this merge
(`transactions_statement_import_source`, `goal_preview_social_proof`). The items
my notes listed as "awaiting GO" (`profile_timezone`, `goal_events`,
`hourly_pay_checkin`) are all applied. No DDL was run this session.

## Android

Not submittable — `google-play-service-account.json` is absent, matching the
known Play-key blocker. iOS only this release.

## Not verified

The merged code has not been run in the simulator. The gate is green and the
merges were clean, but the EAS build failed before compiling, so a release
compile is unproven. Worth a smoke run before you hit Submit for Review.
