# OTA release safety

Applies to every agent (including Claude) and every worktree. Read this before any OTA.
The 17–18 September 2026 incident involved runtime 2.2.6/build 131. On 18 September,
the saved phone unified log explicitly records `Missing EXPO_PUBLIC_SUPABASE_ANON_KEY`
followed by `RCTFatalException`. The 17 September native reports show the same Expo
error-recovery termination, but do not identify the JavaScript exception themselves.

## Required release path

1. Review the intended diff and run its tests plus `npm run test:release`.
2. Confirm the destination channel/runtime and native compatibility against the shipped
   build. `runtimeVersion: { policy: "appVersion" }` does not automatically detect
   incompatible native changes. Dependencies, plugins, native code or permissions
   can require a new store build even when the app version still matches.
3. Run `npm run ota:prepare -- --platform ios` (or `android` / `all` only when intended).
   It fetches EAS production variables, disables local dotenv loading, clears Metro's
   cache, exports source maps, checks the actual launch bundle, uploads maps, and
   seals all output files with SHA-256 hashes. It never publishes. Missing required
   configuration, including Sentry, stops preparation. Client keys must be readable
   by EAS CLI (`sensitive` or `plaintext`, not `secret`). Server secrets stay secret.
4. Test the candidate in a compatible release build on a device: cold launch,
   background/foreground, sign-in/onboarding and the changed flow. Unit tests and
   successful export do not replace device testing. Record the candidate tested.
5. When publication is authorized, use the exact `npm run ota:publish -- <directory>
   "<message>"` command printed by preparation. It rechecks the bundle, hashes and
   production environment, then uses `--input-dir` and `--skip-bundler` to publish
   those same bytes. Config or artifact changes require preparing again.
6. Verify the served update ID, channel, runtime and manifest extras. Check cold
   launch after applying the update and verify a test event actually reaches Sentry.
   Retain the export and its maps with the release evidence.

Do not use bare `eas update`, copy a previous verification result, bypass a failed
gate, or export a second bundle after verifying the first. A new worktree must
include the release scripts; cherry-pick them before staging from older commits.
Do not source a local `.env` as a substitute for correcting production EAS variables:
that masks the gap for the next developer or worktree. These repository rules and
scripts protect this workflow; they cannot prevent someone with EAS credentials
from deliberately bypassing it.

## Crash recovery

If a published OTA causes launch crashes, first inspect the active channel/update
and the known-good embedded build or update. Use an authorized rollback to that
specific runtime. Do not publish a speculative fix repeatedly into the same channel.
Save native reports and the phone unified log; a native Expo error-recovery stack
alone does not identify the underlying JavaScript exception.

## Source references

- [Expo environment usage](https://docs.expo.dev/eas/environment-variables/usage/):
  `eas update --environment` uses the selected EAS variables rather than local dotenv.
- [Expo Router custom entry](https://docs.expo.dev/router/installation/): initialize
  side effects in a custom entry and import Expo Router last.
- [EAS CLI reference](https://docs.expo.dev/eas/cli/): `--input-dir` / `--skip-bundler`.
