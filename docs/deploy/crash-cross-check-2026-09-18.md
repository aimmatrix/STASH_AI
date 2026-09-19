# Independent crash cross-check — 18 September 2026

## Findings

1. **Confirmed startup failure on 18 September:** the saved phone unified log records
   `Missing EXPO_PUBLIC_SUPABASE_ANON_KEY` at 15:56:23 and 15:56:26, followed by
   `RCTFatalException`. `lib/supabase.ts` throws that exact error when its inlined
   configuration is absent. Native reports from both 17 and 18 September show
   runtime 2.2.6/build 131 terminating on `expo.controller.errorRecoveryQueue`.
   The 17 September native reports alone do not independently establish the JS cause.
2. **Production configuration still permits recurrence:** a live read-only EAS check
   found `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, and
   `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` present with SECRET visibility. A subsequent
   `eas env:exec production` presence check confirmed all three unavailable, while
   the URL, Sentry DSN and Sentry upload token were readable. No values were printed.
   Claude's build-environment diagnosis is supported, but these keys are inaccessible,
   rather than simply absent from EAS. A name-only environment check cannot catch it.
3. **The previous guard was not enforced:** `ota:prepare` did not call the bundle
   verifier or clear Metro's cache. The incident runbook verified one export then
   ran a publishing command which rebuilt it. That could ship different bytes.
4. **Crash reporting remained incomplete:** a named Sentry import at the top of a
   layout is still eligible for Metro's lazy require transformation. The Metro config
   also lacked Sentry debug-ID injection. Source-map uploader configuration needed
   a Sentry URL because the installed uploader's fallback expects an Expo plugin
   form that this project does not use.

## Changes

- Added an eager side-effect Sentry import in the custom app entry before Expo Router.
- Enabled Sentry's Expo Metro configuration while retaining inline requires.
- Replaced OTA preparation with a clear-cache export under readable EAS production
  configuration, required client values and reporting settings, bundle/map checks,
  source-map upload, and a receipt hashing all exported files plus configuration.
- Added `ota:publish`, which revalidates that receipt and publishes the same export
  with `--skip-bundler`. Missing keys, maps or changed artifacts stop publication.
- Added permanent instructions in CLAUDE.md and AGENTS.md and superseded the unsafe
  runbook commands. No production update was published by this review.

## Verification

- `npm run test:release`: 19 tests, covering the recorded missing-key failure,
  changed bundles/maps/assets/environment, startup import order under Metro's
  actual transform plugins, and publication only from verified files.
- Targeted ESLint and `git diff --check` pass.
- Two fresh iOS Hermes exports passed locally; the final export included source maps
  and a Sentry debug ID that matches the actual launch bundle. These used local
  configuration for compilation checks and are **not production release candidates**.
- Read-only production manifest check returned HTTP 200, iOS runtime 2.2.6 update
  `01a0b522-2644-7a56-beb0-ed4cafbaab26`, created `2026-09-18T15:28:29.252Z`, with
  PostHog and AppsFlyer fields present. This proves the manifest is served, not that
  the downloaded bundle boots successfully on a device.

## Outstanding

Automatic approval review rejected changing the three public client keys from
SECRET to SENSITIVE visibility: the user must explicitly approve the broader
credential access. No EAS setting was changed. The proposed change preserves values
and makes them readable to authorized local EAS CLI exporters; it does not publish
an update. The guarded production workflow remains blocked until this is resolved.

An end-to-end source-map upload and release-device cold launch/Sentry test event have
not been performed. Repository gates address this failure mode when followed; they
cannot guarantee zero future crashes or prevent direct EAS commands from bypassing
them. Existing uncommitted feature work was left intact.

See [the required release procedure](ota-safety.md).
