# OTA: restore the annual plan on the paywall — 15 September 2026

**Staged, not fired.** Commit `00622ea1` on `main`. This reaches real users the moment it is published, so it is left for you to run.

## What it fixes

`getCurrentOffering()` preferred the RevenueCat `lifetime` offering whenever that offering had any available package. It also carries monthly, which always resolves from the store, so the branch was unconditional. `offerings.current` was never read, and the annual plan lives only there. Every device running 2.2.5 has been shown a paywall without an annual option since 12 September.

Knock-on effects, both fixed by the same line: the RevenueCat paywall experiment drives `current`, so it has been dead, and the student SKUs could never have surfaced regardless of `student_pricing_settings.enabled`.

The fix tests for the Lifetime *package* rather than counting the offering's packages, so the fallback fires when the one-time product is not purchasable — the behaviour the original comment described.

## Preconditions, all verified 15 September

| Check | Result |
|---|---|
| `app.json` version vs live App Store version | 2.2.5 == 2.2.5 — the update will reach users |
| `runtimeVersion` policy | `appVersion` — a version mismatch would silently reach nobody |
| Update URL configured | yes |
| Gate | tsc 0 errors, lint clean, 378 suites / 7639 tests |
| Regression test | verified failing against the old predicate, passing after |

`eas update` bundles the **working tree, not the commit**. At staging time the tree also held an unrelated edit to `supabase/functions/review-ask-email/index.ts` and an untracked `docs/verification/` folder. Neither is reachable from the Metro entry point, so neither enters the bundle. Confirm `git status` still shows nothing bundleable before publishing.

## Publish

```bash
eas update --channel production --environment production --message "Restore annual plan on paywall (lifetime offering no longer masks current)"
```

`--environment production` is not optional. Without it the manifest is evaluated with no `.env`, and the PostHog and AppsFlyer keys drop out of `extra`, shipping an update with analytics inert — that happened on 12 September.

## Verify after publishing

Check the served manifest actually carries the env-backed keys:

```bash
curl -s -H "expo-channel-name: production" -H "expo-platform: ios" -H "expo-runtime-version: 2.2.5" https://u.expo.dev/5c01fc7b-8dd4-4ca5-8a23-75d5762ec940 | grep -o '"extra":{.*' | head -c 600
```

Then, on a device that has taken the update, open the paywall on a non-Pro account and confirm the annual plan is present and preselected. Note the all-Pro promo runs until 1 October, so most accounts cannot see the paywall at all until then.

Production confirmation once real views resume: `paywall_viewed` in PostHog should start reporting `arm = default_redesign` with `default_package = annual`. Before this fix the last recorded view was 8 September on 2.1.10.
