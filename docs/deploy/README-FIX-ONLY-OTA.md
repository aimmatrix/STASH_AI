# Fix-only OTA — 15 September 2026

**Staged, not fired.** Branch `ota/fix-only-2026-09-15`, based on `8cedb08b` — the exact commit already live in production since the 14 September update. Four fixes on top of it, nothing else.

## Run it from this directory

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-ota-fixonly
eas update --branch ota/fix-only-2026-09-15 --channel production --environment production --message "Free accounts trapped on the onboarding screen; restore the annual plan on the paywall"
```

`eas update` bundles **the working tree you run it in**, so this must run here and not in `STASH_AI-main` — main carries shopping lists, the new Solon voices and whatever the other session is mid-edit on. This is a git worktree sharing the same `.git`, so the branch is already visible from main; only the checked-out files differ.

`--environment production` is not optional. Without it there is no `.env` at manifest evaluation and the PostHog and AppsFlyer keys silently vanish from the published manifest — that happened on 12 September. Afterwards, curl the served manifest and confirm `extra.expoClient.extra` still carries them.

## What ships

| Commit | Fix |
|---|---|
| `f5a533fb` | **Paywall: the annual plan comes back.** `getCurrentOffering()` preferred the RevenueCat `lifetime` offering whenever it had any package — and it carries monthly, so that branch was unconditional. `offerings.current`, the only place annual lives, was never read. Every device on 2.2.5 has seen a paywall with no annual option since 12 September, and the RC paywall A/B has been dead alongside it. |
| `b5975d41` | **Solon calls route to the loudspeaker** instead of the earpiece. |
| `d84d7e91` + `46d32ba6` | **The onboarding trap.** Any account with `has_completed_onboarding = false` was replaced back to `/(auth)/onboarding` on every navigation, so tapping "Log in" bounced in the same tick and the screen never appeared to move. 43 recorded round-trips across 5 users; **55 real accounts** are in that state. "Log in" now drops the stale session first, so they arrive at login as a stranger and nothing bounces them. |

Nine files, +474/−85. Full diff: `git diff 8cedb08b..HEAD`.

## What is deliberately left out

Everything on `main` that is a feature rather than a fix:

- `86119e68` shopping lists — new screens, a new Gemini tool surface, a migration and an edge-function change
- `d73d15cd` `5a5cc406` `ba152ca1` Solon ElevenLabs voices, the fifth character, the intensity dial, the picker copy
- `2de62385` the student-pricing readiness gate (scripts and docs only — cannot reach a bundle either way)

None of it is lost; it stays on `main` for a later update. Excluding the shopping-list **client** is safe in both directions: its migration and edge function may already be live, and a server ahead of its client is fine — the reverse would not be.

## Verified here, 15 September

| Check | Result |
|---|---|
| `app.json` version vs live App Store version | 2.2.5 == 2.2.5 (iTunes lookup, `&country=gb`) — the update will reach users |
| `runtimeVersion` policy | `appVersion` — a mismatch would silently reach nobody |
| Cherry-picks | all four applied clean, no conflicts; no overlap with any excluded commit's files |
| Gate, run in this worktree | tsc clean, expo lint clean, **380 suites / 7667 tests green** |
| Suite delta vs main | exactly the 6 shopping-list suites, as expected |
| Fix coverage present | `authRoute` (25), `planWelcomeRearm` (3), `lifetimePlanHelpers` — 40 tests |
| Shopping-list code absent | `lib/shoppingLists.ts`, `app/shopping-lists/`, `components/ShoppingListsCard.tsx` all absent |
| Working tree | clean apart from this file |

## How it reaches people

`fallbackToCacheTimeout: 0`, so the app never blocks on an update at launch: it downloads in the background and applies on the **next** launch. A trapped user's first launch after you publish is still trapped; their second is fixed. No App Store build needed — every affected account already has the app.

## Afterwards

- Re-run the bounce query: `$screen` events ordered by `distinct_id, timestamp`, looking for `/login` → `/onboarding` neighbour pairs ≤2s apart. New rows should stop within a launch or two.
- The 55 accounts are **freed, not finished**. They still have `has_completed_onboarding = false` and will land in onboarding on open; the difference is they can now reach login and sign in as themselves. Whether to email that cohort is a separate decision.
- This worktree can be removed once published: `git worktree remove ../STASH_AI-ota-fixonly`. The branch survives on its own.

## Notes for whoever picks this up

`node_modules` here is a symlink to the one in `STASH_AI-main`, and `.env`, `expo-env.d.ts` and `.expo/types/` were copied in because they are gitignored and a fresh worktree has none of them. `.expo/types/router.d.ts` came from main, so it declares a few routes (the shopping-list ones) that do not exist on this branch — types only, stripped from any bundle, and nothing here references them. Expo regenerates it on the next `expo start`.
