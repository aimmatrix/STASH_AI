# Which build can receive which OTA

Written 2026-10-10 from `app.json` / `app.config.js` history on `origin/main` (6b7f9c0a). The repo has **no git tags**, so
every row below is tied to the commit that set the version, and "shipped" claims are marked where git cannot prove
them. Store state (what is live, what is in review) comes from earlier sessions' notes and must be re-read from
App Store Connect and the Play console before anyone relies on it.

## The rule

- `app.json` sets `runtimeVersion: { policy: "appVersion" }` and `updates.url` (project `5c01fc7b-…`). The runtime a
  binary asks for is its own **marketing version string**, for example `2.3.2`. There is no separate runtime number.
- An OTA published while `app.json` `version` says `2.3.2` is only ever offered to binaries whose version is `2.3.2`.
  Build number and platform do not matter to that match, but each platform is published separately (`--platform`).
- A binary applies the update on its **next cold launch** after fetching it (`fallbackToCacheTimeout: 0`).
- The updater is in the binary. **Builds before 2.2.4 have no updater and never will.** Git has the wiring from 2.2.3
  build 127 (`aad8642c`, 9 Sep), but the notes record 2.2.4 (live 10 Sep) as the first release users actually had it
  on, so treat 2.2.3 as "unproven" unless App Store Connect shows build 125-127 reached the public.
- A new native dependency, plugin or permission needs a new store build even when the version string is unchanged
  (`docs/deploy/ota-safety.md`, rule 2). The version string alone does not prove JavaScript from `main` runs on an
  older binary.

## Build to runtime

iOS build numbers are what `app.json` held at the version's bump commit and at its last build commit. EAS
auto-increment moves the number between those two, so a store build can sit anywhere in the range. App Store Connect
is the only authority for "which build number is that review/release".

| Version (= OTA runtime) | iOS build(s) in git | Android versionCode | Updater in binary | Can receive an OTA from `main` today | Notes |
|---|---|---|---|---|---|
| ≤ 2.2.2 | ≤ 124 | ≤ 12 | No | No, never | Reachable only by store update or push/email |
| 2.2.3 | 124-127 | 12 | In git from build 127 | Unproven | Probably not released to the public; check ASC |
| 2.2.4 | 128 (bump), 129 per the `min_supported_ios_build` comment | 12 | Yes | No (nobody publishes to this runtime) | First release with the updater, live 10 Sep |
| 2.2.5 | 129-130 | 12 | Yes | No | Has no in-app update banner and no `app_update` push handler (both arrived 15 Sep) |
| **2.2.6** | **130-131** (131 shipped) | 12 | Yes | **No, see below** | Largest 30-day cohort (20 people on 10 Oct), 0 active in the last 7 days |
| 2.2.7 | 132 (reverted), 136 | 15 | Yes | No | Native build for AI brain v2, superseded by 2.3.0; first binary with the update wall. Not a store release as far as the notes show |
| 2.3.0 | 139-140 | 15-17 (vc17 live in Play Production) | Yes | Only if still being published to | iOS and Android OTAs exist per the notes |
| 2.3.1 | 140-143 (143 shipped) | 17-18 | Yes | Yes | OTAs published for both platforms |
| **2.3.2** | **144** | 19-20 (vc20 in Play Alpha) | Yes | **Yes: the live iOS line** | iOS live 7 Oct |
| 2.3.3 | 145 | 21 | Yes | Yes once live | Submitted 9 Oct (iOS waiting for review, Play production in review). Reports from internal devices already, so counts of "2.3.3" are not customers yet |

"Can receive an OTA from `main`" means: if the next fix is published against that runtime, will the people on it get it.
For every runtime except the live one and its immediate predecessor the honest answer is "only if someone prepares and
publishes a separate OTA for that runtime", which `ota:prepare` does one platform and one version at a time.

### Why 2.2.6 is a special case

Runtime `2.2.6` exists and has been published to before (rollback `df8d0a43` and a fix-only OTA `0ef44c83`, 17 Sep). What
cannot happen is shipping **`main`** to it: `main` carries `version: 2.3.3`, so `ota:prepare` from `main` targets
runtime `2.3.3`. A 2.2.6 OTA must be built from `ef0e13a0` (the build 131 commit) plus cherry-picked fixes, with
`version` left at `2.2.6`. Between `ef0e13a0` and `main` the native config changed in ways that make a plain
re-publish of `main`'s JavaScript to 2.2.6 unsafe to assume: App Tracking Transparency and the AppsFlyer tracking
keys were removed from the binary (`NSUserTrackingUsageDescription`, `NSPrivacyTracking`), the entry file moved from
`expo-router/entry` to `index.js`, and the microphone wording changed. `package.json` dependencies are the same, but nobody has proven that `main` runs on the 2.2.6 binary, and a launch crash on a dormant cohort would be invisible.

So the realistic routes to the 2.2.6 cohort are the two that do not need an update to run:

1. **A push** to its token holders. 2.2.6 already handles `data.type = 'app_update'` by opening the App Store listing
   (`app/_layout.tsx` at `ef0e13a0`, line 372). Draft in `docs/ops/update-push-2-2-6.md`.
2. **The existing dashboard banner**, which 2.2.6 has (`components/UpdateAvailableBanner.tsx`), but it only shows to
   someone who opens the app. The people on 2.2.6 have mostly stopped opening it.

`min_supported_ios_build` (129 on 10 Oct) cannot move 2.2.6 either: the update wall that reads it first shipped in
2.2.7 build 136 (`7db270d8`, 21 Sep). Build 131 does not contain it, so raising the floor above 131 blocks nobody who is
still on 2.2.6 and only affects 2.2.7+ installs that are already below it (none).

## Update surfaces by version

| Surface | 2.2.4 | 2.2.5 | 2.2.6 | 2.2.7+ / 2.3.x |
|---|---|---|---|---|
| Dashboard "Update available" banner (iOS, store lookup, dismissable) | no | no | yes | yes |
| `app_update` push tap opens the App Store (`notify-app-update`, daily 10:30 UTC) | no | no | yes | yes |
| Blocking wall from `app_config.min_supported_ios_build` | no | no | no | yes |
| Soft update prompt (this branch, once per store version, iOS + Android) | no | no | no (needs a separate OTA) | yes, via OTA to runtimes that are still published to |
| Email (`adhoc-email`, `update_ios`) | server-side, any version | | | |
| Blocking wall from `app_config.min_supported_android_version_code` (Android) | no | no | no | only in bundles from `feat/force-update-android` onwards (Android 2.3.5 OTA, then 2.3.6); see `docs/ops/force-update-2026-11.md` |

Android has no store-version lookup and no banner: 2 Android accounts were active in the last 30 days on 10 Oct.

## How to check a runtime before trusting this table

The served manifest answers "what would a 2.3.2 iOS device get right now" without touching anything:

```bash
curl -s -H "expo-channel-name: production" -H "expo-platform: ios" -H "expo-runtime-version: 2.3.2" \
  https://u.expo.dev/5c01fc7b-8dd4-4ca5-8a23-75d5762ec940 | grep -o '"id":"[^"]*"\|"commitTime[^,]*\|"extra":{.\{0,200\}' | head
```

Change the platform (`ios` / `android`) and runtime to match the row. The update `id`, its commit and the manifest
`extra` (PostHog and AppsFlyer keys present) are the evidence `docs/deploy/ota-safety.md` asks for. For who is on which
build, run `scripts/ops/sql/version-report.sql`.
