# Runtime 2.2.6 launch crash — OTA bundles built without the Supabase anon key (2026-09-17/18)

## What happened

Every device on runtime 2.2.6 (App Store 2.2.6 build 131 and TestFlight) that applied
either OTA published on 17 Sep (`4329155e`, from `main`) or the fix-only OTA at 23:48Z
(`0ef44c83`, from `../STASH_AI-ota-226-income`) crashed about one second after launch,
on every launch, until a roll-back reached it. Brand-new App Store sign-ups on 18 Sep
died 1–2 minutes into onboarding and never came back.

The exact line, from the phone's unified log (`pymobiledevice3 syslog collect`):

```
Unhandled JS Exception: Error: Missing EXPO_PUBLIC_SUPABASE_ANON_KEY. The bundler had no .env when it built this bundle.
*** Terminating app due to uncaught exception 'RCTFatalException: Unhandled JS Exception: ...'
```

The `.ips` crash reports only show `expo.controller.errorRecoveryQueue` → `[NSException raise]` → SIGABRT;
the JS message is never in them. The unified log is the only place it appears.

## Root cause

`eas update --environment production` exports the bundle with `EXPO_NO_DOTENV=1` and
**only** the EAS-hosted environment variables (`eas-cli/build/commands/update/index.js`,
`maybeServerEnv`). Local `.env` is ignored. `babel-preset-expo` inlines
`process.env.EXPO_PUBLIC_*` from the transform worker's environment, so every var that is
not on EAS `production` (or is `secret` visibility, which eas-cli cannot read locally)
becomes `undefined` in the bundle. EAS holds the Supabase **URL** and the PostHog/AppsFlyer
values in plaintext, but not the anon key or the RevenueCat keys — which is why the error
names only `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

It did not bite before 17 Sep because Metro's transform cache is not keyed on env values:
a `lib/supabase.ts` transform cached by an earlier Metro run that *had* `.env` kept the key
in later exports. A fresh worktree (or a cleared cache) exposes the gap. The same cache can
ship **stale** values just as silently.

Proof, local export from the fix-only worktree with the same command shape:

| export | `SUPABASE_URL` | `SUPABASE_ANON_KEY` | `REVENUECAT_IOS_KEY` |
|---|---|---|---|
| shell env sourced, cache reused | in bundle | **absent** | **absent** |
| shell env sourced, `--clear` | in bundle | in bundle | in bundle |

`node scripts/ota-verify-bundle.js <export-dir>` reproduces that table and exits 1 on the first row.

## Fix — run these in order

### 1. Stop the bleed now (roll every 2.2.6 device back to the embedded bundle)

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-main && eas update:roll-back-to-embedded --branch production --runtime-version 2.2.6 --message "rollback 0ef44c83: bundle built without EXPO_PUBLIC_SUPABASE_ANON_KEY, crash on launch" --non-interactive
```

Crashing phones self-heal: expo-updates' error recovery waits for the remote check on a
fatal launch, so the directive is fetched on the next one or two opens. This is the same
step that recovered the TestFlight phone on 17 Sep. Income save is broken on the embedded
bundle (42501, non-fatal) — step 2 restores it.

### 2. Publish the fix-only OTA correctly (income fix on build 131's exact commit)

From the worktree, with the values in the **shell** so `EXPO_NO_DOTENV` cannot drop them,
and with the Metro cache cleared:

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-ota-226-income && set -a && source ./.env && set +a && EXPO_NO_DOTENV=1 npx expo export --platform ios --clear --output-dir /tmp/ota-check && node /Users/ammad/Downloads/Projects/STASH_AI-main/scripts/ota-verify-bundle.js /tmp/ota-check
```

Only if that prints `[ota-verify] OK`:

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-ota-226-income && set -a && source ./.env && set +a && eas update --channel production --environment production --clear-cache --message "income save fix on build 131 bundle (ef0e13a0 + 0df865a2), env inlined from shell — supersedes 0ef44c83 crash" --non-interactive
```

`--environment production` stays: it is what puts PostHog/AppsFlyer into the manifest `extra`.
The sourced shell supplies what EAS lacks; EAS values override the shell where both exist.

### 3. Verify what is actually served

```bash
curl -s -H "expo-platform: ios" -H "expo-runtime-version: 2.2.6" -H "expo-channel-name: production" -H "expo-protocol-version: 1" -H "expo-api-version: 1" -H "Accept: multipart/mixed" https://u.expo.dev/5c01fc7b-8dd4-4ca5-8a23-75d5762ec940 | grep -oE '"id":"[^"]+"|"createdAt":"[^"]+"|posthogProjectToken|appsflyerDevKey' | head -5
```

The `id`/`createdAt` must be the new group; `posthogProjectToken` and `appsflyerDevKey` must appear.
The launch asset itself is 403 without EAS auth, which is why step 2 verifies the bundle locally first.

### 4. Make it impossible to repeat — put the client keys on EAS

The anon key and RevenueCat public keys are client-shipped, so plaintext visibility is correct:

```bash
cd /Users/ammad/Downloads/Projects/STASH_AI-main && set -a && source ./.env && set +a && for n in EXPO_PUBLIC_SUPABASE_ANON_KEY EXPO_PUBLIC_REVENUECAT_IOS_KEY EXPO_PUBLIC_REVENUECAT_ANDROID_KEY; do eas env:create --environment production --name "$n" --value "${(P)n}" --visibility plaintext --non-interactive || eas env:update --environment production --name "$n" --value "${(P)n}" --visibility plaintext --non-interactive; done
```

Then `npm run check:env production` should report no gaps. After this, step 2's `source .env`
becomes belt-and-braces rather than load-bearing.

### 5. Lift the 17 Sep rule

"No OTA from `main` to 2.2.6 until the throwing line is known" is resolved: the throwing line
was the build environment, not app code. `main` can be published to 2.2.6 again — with the
step-2 procedure, never bare `eas update --environment production`.

## Every future OTA

1. `set -a; source .env; set +a` in the directory you publish from.
2. `EXPO_NO_DOTENV=1 npx expo export --platform ios --clear --output-dir /tmp/ota-check && node scripts/ota-verify-bundle.js /tmp/ota-check` — must print OK.
3. `eas update --channel production --environment production --clear-cache --message "…"`.
4. curl the served manifest (step 3 above) and check the group id and `extra`.

## Triage without a crash reporter (what finally answered this)

```bash
pip3 install --user pymobiledevice3
~/Library/Python/3.9/bin/pymobiledevice3 crash pull ./crash          # .ips files, incl. Retired/
~/Library/Python/3.9/bin/pymobiledevice3 syslog collect ./dev.logarchive
/usr/bin/log show --archive ./dev.logarchive --predicate 'process == "StashAI"' --start "2026-09-18 15:56:20" --end "2026-09-18 15:56:30" --style compact --info | grep -E 'Unhandled JS Exception|Uncaught error'
```

`log` must be `/usr/bin/log` — zsh's builtin shadows it. Sentry has no DSN and PostHog
has no `$exception` capture, so a launch crash reports nowhere else.
