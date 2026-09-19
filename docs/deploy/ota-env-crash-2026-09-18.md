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
the readable EAS-hosted variables overlaid on the inherited shell environment
(`eas-cli/build/commands/update/index.js`, `maybeServerEnv`). Local `.env` is ignored.
`babel-preset-expo` inlines
`process.env.EXPO_PUBLIC_*` from the transform worker's environment, so every var that is
not on EAS `production` (or is `secret` visibility, which eas-cli cannot read locally)
becomes `undefined` unless supplied by the inherited shell. The independent check
found the Supabase **URL** readable with sensitive visibility, while the anon key
and RevenueCat keys had secret visibility and were unavailable to OTA exports.
The missing anon key is the value named by the startup exception.

The original investigation attributed the delayed appearance to Metro transform caching:
a `lib/supabase.ts` transform cached by an earlier Metro run that *had* `.env` kept the key
in later exports. A fresh worktree (or a cleared cache) exposes the gap. The same cache can
ship **stale** values just as silently.

Proof, local export from the fix-only worktree with the same command shape:

| export | `SUPABASE_URL` | `SUPABASE_ANON_KEY` | `REVENUECAT_IOS_KEY` |
|---|---|---|---|
| shell env sourced, cache reused | in bundle | **absent** | **absent** |
| shell env sourced, `--clear` | in bundle | in bundle | in bundle |

`node scripts/ota-verify-bundle.js <export-dir>` reproduces that table and exits 1 on the first row.

## Release procedure — superseded after independent review

Use [OTA release safety](ota-safety.md) and `npm run ota:prepare` / `npm run ota:publish`.
The original procedure sourced `.env`, checked one export, then ran `eas update`
which exported again. That did not guarantee the published bytes were the checked
bytes and masked the EAS visibility problem for subsequent worktrees.

The independent 18 September check found the anon key and both RevenueCat keys
**existed** on EAS production but had **SECRET** visibility. `eas env:exec production`
could read the URL and Sentry DSN, but could not read these three client keys.
The original assertion that these keys were absent from EAS was too broad: they
were unavailable to the local exporter. A name-only `check:env` is insufficient.

Do not infer native compatibility from this incident's environment root cause.
`main` still needs comparison with the shipped native build before any OTA.

## Triage without a crash reporter (what finally answered this)

```bash
pip3 install --user pymobiledevice3
~/Library/Python/3.9/bin/pymobiledevice3 crash pull ./crash          # .ips files, incl. Retired/
~/Library/Python/3.9/bin/pymobiledevice3 syslog collect ./dev.logarchive
/usr/bin/log show --archive ./dev.logarchive --predicate 'process == "StashAI"' --start "2026-09-18 15:56:20" --end "2026-09-18 15:56:30" --style compact --info | grep -E 'Unhandled JS Exception|Uncaught error'
```

`log` must be `/usr/bin/log` — zsh's builtin shadows it. At incident triage, reporting was unavailable. The independent EAS check later
confirmed a readable production Sentry DSN; delivery from a release device still
needs a real test event. A configured DSN alone does not prove reporting works.
