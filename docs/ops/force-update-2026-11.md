# Force old versions to update (stream K, 2 Nov 2026)

Owner decision 2 Nov: **old versions must update.** This note covers the iOS floor raise (ready, needs the owner's go),
the Android wall (built on `feat/force-update-android`, not shipped) and drafts for people the wall can't reach.

**Nothing here has been written to production.** All numbers come from read-only queries run on 2 Nov 2026,
16:00–17:10 UTC. Re-run them before acting, because they will have moved.

## Handoff

- **Done:**
  - Android blocking wall in `lib/appUpdate.ts`. It mirrors iOS and fails open on the same rules.
  - Store link helper `openStoreListing()`: Play Store app on Android, web listing as fallback, App Store on iOS.
  - The `app_update` push tap now opens the right store per platform (`app/_layout.tsx`, one line).
  - Wall padding clears Android's edge-to-edge system bars.
  - Migration **file** seeding `min_supported_android_version_code = 1`, which walls nobody. Not applied.
  - Tests.
  - iOS readiness numbers, the prepared floor SQL, and the push and email drafts below.
- **Verified:**
  - `tsc --noEmit` exit 0.
  - eslint on the changed files: 0 errors. The 4 `import/first` warnings are the jest-mock pattern already on `origin/main`.
  - jest: see the commit message for the suites and counts.
  - Prod data checked read-only with `supabase db query --linked` (inside `begin transaction read only` where possible), the PostHog HogQL API and the iTunes lookup.
- **Owner must:**
  1. Give the go, and pick the value, for the iOS floor raise below.
  2. Merge this branch and ship it in an Android 2.3.5 OTA, and later 2.3.6, before an Android floor means anything.
  3. Approve or reword the drafts.
- **Shared file touched:** `app/_layout.tsx` gets one import and one changed line in the `app_update` push handler. Order this merge after F and I if they touch the same file.

## 1. iOS readiness

| Fact | Value | Source |
|---|---|---|
| Current floor `min_supported_ios_build` | **129**, set 2026-09-22 12:57:55 UTC | `app_config` row |
| Live App Store version | 2.3.5, released 2026-10-27, minimum iOS 16.4 | iTunes lookup, `country=gb` |
| 2.3.5 store build number | **154** | `auth.sessions` user agents `StashAI/154`; PostHog `$app_build` for 2.3.5 |
| Binaries that contain the wall | 2.2.7 (build 136) and later | `docs/ops/build-runtime-map.md` |
| Active people below iOS 16.4 | **0 seen.** Lowest Darwin in any session user agent is 23.0 (iOS 17.0). | `auth.sessions.user_agent` |

On the iOS check: Darwin in a session user agent is fixed when the session starts, and an iPhone's iOS only goes up, so
nobody we have a record of is stuck below 16.4. Three active people have no Darwin user agent on record, so their iOS is
unknown.

**Who each floor would wall.** These are real iOS people seen in PostHog in the last 90 days, joined to accounts, with
anonymous and internal accounts excluded. Each person is counted at the newest build they were seen on.

| Floor | Builds walled | People walled (90 days) | of them seen in last 30 days | of them seen in last 7 days |
|---|---|---|---|---|
| 143 | 2.3.0 (140) | 12 | 6 | 1 |
| 145 | 2.3.0, 2.3.1 (143), 2.3.2 (144) | 23 | 17 | 1 |
| 149 | the above plus 2.3.3 (145) | 34 | 28 | 1 |
| **154** | the above plus 2.3.4 (149) | **42** | 36 | **5** (of 12 iOS people seen this week) |

A further 48 people seen in the last 90 days are on builds older than 136, mostly 2.2.6 (build 131, 16 people) and 2.1.9
(build 111, 16 people). **No floor value reaches them.** They are covered in section 4.

**Recommendation: 154.** It's the only value that puts everyone on the build where the 14-day clock and the current
paywall run (`project_stashbot_migration_applied_2026-10-27`). This would wall 5 people who were active this week until
they tap Update. The cost is one App Store update; nobody is stuck on an old iOS. If you'd rather go in stages, use 149
first: it walls 1 person active this week.

Also walled at 154: any internal TestFlight installs of 2.3.5 builds 150–153. Update those phones to the store build first.

### Prepared change (owner runs it; I don't write to prod)

To raise the floor, run this in the Supabase SQL editor for project `inilmwnucqhxdnznlidt`:
`update public.app_config set value = '154'::jsonb, updated_at = now() where key = 'min_supported_ios_build';`.
It should report one row updated.

**Rollback value: 129.** That was the value from 22 Sep to the change. Rolling back means the same statement with `'129'::jsonb`. Do it only if
the wall misfires. Devices cache the floor for up to 1 hour, so a rollback takes up to an hour to release everyone.

**Verify before and after:** `select key, value, updated_at from public.app_config order by key;`. Before the change
it shows 129; after, 154 with a fresh `updated_at`. To see who's still behind, run `scripts/ops/sql/version-report.sql`
query 1 the day before and a few days after. The 2.3.0–2.3.4 rows should shrink as people update. A person who updates
reports 2.3.5 only after they open the new build.

What the walled person sees: one full-screen "Update Stash" screen with one button that opens the App Store, and no
dismiss. It appears at the next launch or foreground after their cached floor expires, before sign-in too. It goes
away once they're on build 154.

## 2. Android wall

**How it works:** `getUpdateAvailability()` on Android reads `app_config.min_supported_android_version_code`. The 1-hour
cache is stored separately from the iOS one. The function compares that value with the installed versionCode
(`expo-application` `nativeBuildVersion`) through the same `isBuildBlocked`.

**Fails open:** each of the following means no wall:
- no row;
- a read error or timeout (8 s);
- a non-integer, zero or negative value;
- a dotted or unreadable versionCode;
- a dev build;
- web.

There is no Android nudge card, because Play has no public version lookup. The once-per-release soft prompt in
`lib/softUpdatePrompt.ts` is unchanged. The wall's button opens `market://details?id=com.ammadd04.stashai`, falling back
to the Play web listing.

**Migration file** `supabase/migrations/20261102170000_app_config_min_supported_android_version_code.sql` seeds the row
at **1**, which walls nobody, with `ON CONFLICT DO NOTHING`. It isn't applied. Apply it by name, never with `supabase db push`.

**Who can receive the Android wall code.** The wall runs only where a bundle containing this branch is running.
Updates were checked against the served manifest at `u.expo.dev`, channel `production`, on 2 Nov.

| Android runtime (versionCode) | Update served today | Gets the wall by OTA? |
|---|---|---|
| 2.3.5 (24–27; 27 sent to Play) | yes, 2 Nov 14:42 UTC (group a70a79d0 @287ba4b3) | **Yes:** the next Android 2.3.5 OTA from a `main` that includes this branch |
| 2.3.4 (22–24) | yes, 26 Oct | Only with a separate OTA prepared for runtime 2.3.4 from that version's line. `ota:prepare` from `main` targets 2.3.5 |
| 2.3.1 (17–19) | yes, 25 Oct | Same: separate runtime OTA only |
| 2.3.0, 2.3.2, 2.3.3 | none | Unproven. A separate runtime OTA would have to be built and tested first |
| 2.2.x (≤ 15) | none | No. Store update only |
| 2.3.6 and later | n/a | **Yes:** built in |

**Who it would matter for today:** real Android people seen in the last 30 days are on 2.3.0 (vc17, 1 person), 2.3.3
(vc21, 2) and 2.3.4 (vc24, 1). None of them run a runtime that gets the wall from `main`. Android has had **0 push tokens
ever**, so for those 4 people the only reach is email.

The wall is forward-looking: once it's in the 2.3.5 OTA and in 2.3.6, raising the Android floor will work on every
later release. The first useful Android floor is 2.3.6's versionCode, set after 2.3.6 is live on Play. Setting **27**
before then walls only 2.3.5 test builds 24–26 that have taken the OTA. Confirm the production versionCode in Play
Console before choosing.

## 3. Ship order

1. Merge `feat/force-update-android`. The code is inert without a raised row.
2. Optional: apply the migration file, which seeds the inert row.
3. Raise the iOS floor (section 1). This needs no OTA: every iOS build from 136 already has the wall.
4. Publish the next iOS and Android 2.3.5 OTAs from `main` through `npm run ota:prepare` / `ota:publish`. iOS gets the
   push-tap fix; Android gets the wall code.
5. After 2.3.6 is live on Play, raise `min_supported_android_version_code` to its versionCode.

## 4. Drafts for 2.2.6 and older (NOT SENT)

The wall can't reach these people. Their only routes are a push whose tap opens the store, and email.

**Reach, 2 Nov.** Real iOS accounts; internal and anonymous accounts excluded.

| Cohort | Active 90 days | With push token, update pushes on | With email |
|---|---|---|---|
| 2.2.6 (build 131) | 15 | 7 | 15 |
| Version not recorded, last sign-in on build < 136 | 35 | 6 active in 90 days (29 ever) | 163 ever |

**Already sent:**
- the generic "Update available" push, once per store version (37 people at 2.3.5);
- the `update_ios` email to 32 people on 22 Sep, 0 opens recorded.

So the copy below changes the reason and the ask. It doesn't repeat the old message.

### Push

Send path: `docs/ops/update-push-2-2-6.md`. It needs the `update_226` campaign in `adhoc-push`, which isn't built yet.
`data.type` must be `app_update`; 2.2.6 opens the App Store on tap.

- Title: `Your Stash can't get fixes any more`
- Body: `This version is too old to receive our fixes. Updating takes about a minute — your account and everything in it stay as they are.`

### Email

Use a new campaign in `adhoc-email` with a new touch key, e.g. `adhoc:update_ios:2026-11`. The September key's once-guard
would skip everyone it already reached. Class `marketing`, so consent and the 7-day cap apply.

- Subject: `Your Stash is too old to get our fixes`
- Heading: `Update Stash from the App Store`
- Paragraph 1: `{greeting} the version of Stash on your phone is too old to receive our fixes. The current version works out what you can spend until payday from a screenshot of your banking app.`
- Paragraph 2: `Open the App Store, search for Stash AI and tap Update. It takes about a minute, and your account and everything in it stay exactly as they are. You'll need iOS 16.4 or later.`
- Button: `Update in the App Store` → `https://apps.apple.com/app/id6760971684`

### Android (4 people, email only)

Same email with `Google Play` in place of `App Store`, the button pointing to
`https://play.google.com/store/apps/details?id=com.ammadd04.stashai`, and no iOS line. Android has no push tokens.

Don't claim bank syncing in either draft until stream A says it's live.
